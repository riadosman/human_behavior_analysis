import pandas as pd
import pyodbc # ODBC (Open Database Connectivity) kütüphanesi, Python'dan SQL Server'a bağlanmak için kullanılır.
from datetime import date, timedelta

# 1. CSV Okuma ve Temizleme
df = pd.read_csv("human_digital_behavior_wellbeing.csv")

try:
    # 2. SQL Server Bağlantısı (Windows Authentication)
    conn = pyodbc.connect(
        r'DRIVER={ODBC Driver 17 for SQL Server};'
        r'SERVER=np:\\.\pipe\sql\query;'
        r'DATABASE=HumanBehaviorDB;'
        r'Trusted_Connection=yes;'
        r'Encrypt=yes;'
        r'TrustServerCertificate=yes;'
    )
    cur = conn.cursor()

    # Sabit Referans Verileri Ekleme Yardımcı Fonksiyonu
    def get_or_create_id(table, id_col, name_col, val):
        cur.execute(f"SELECT {id_col} FROM {table} WHERE {name_col} = ?", (val,))
        row = cur.fetchone()
        if row:
            return row[0]
        cur.execute(f"INSERT INTO {table} ({name_col}) OUTPUT INSERTED.{id_col} VALUES (?)", (val,))
        return cur.fetchone()[0]

    cihaz_map = {c: get_or_create_id("Cihaz_Turleri", "cihaz_id", "cihaz_adi", c) for c in ['Akıllı Telefon', 'Bilgisayar', 'Tablet']}
    akt_map = {a: get_or_create_id("Aktivite_Kategorileri", "kategori_id", "kategori_adi", a) for a in ['Sosyal Medya', 'Video İzleme', 'Oyun', 'Üretkenlik', 'Fiziksel Aktivite', 'Açık Hava']}

    # 3. Satır Satır 10 Tabloya Dağıtım
    for idx, row in df.iterrows():
        meslek_id = get_or_create_id("Meslekler", "meslek_id", "meslek_adi", str(row.get('occupation', 'Diğer')))
        egitim_id = get_or_create_id("Egitim_Seviyeleri", "egitim_id", "seviye_adi", str(row.get('education_level', 'Lisans')))

        kullanici_id = idx + 1001
        uzaktan = 1 if str(row.get('remote_work', 'No')).lower() in ['yes', 'true', '1'] else 0

        cur.execute("SELECT 1 FROM Kullanicilar WHERE kullanici_id = ?", (kullanici_id,))
        if not cur.fetchone():
            cur.execute("""
                INSERT INTO Kullanicilar (kullanici_id, yas, cinsiyet, meslek_id, egitim_id, calisma_duzeni, uzaktan_calisma)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (kullanici_id, int(row.get('age', 25)), str(row.get('gender', 'Belirtilmemiş')), meslek_id, egitim_id, str(row.get('work_schedule', 'Sabit')), uzaktan))

        kayit_tarihi = date(2026, 10, 1) + timedelta(days=(idx % 60))
        hafta_sonu = 1 if kayit_tarihi.weekday() >= 5 else 0
        sinav = 1 if str(row.get('exam_period', 'No')).lower() in ['yes', 'true', '1'] else 0
        rutin = min(max(float(row.get('routine_consistency_score', 70.0)), 0), 100)

        cur.execute("""
            INSERT INTO Gunluk_Oturumlar (kullanici_id, kayit_tarihi, hafta_sonu_mu, sinav_donemi_mi, rutin_tutarlilik_skoru)
            OUTPUT INSERTED.oturum_id
            VALUES (?, ?, ?, ?, ?)
        """, (kullanici_id, kayit_tarihi, hafta_sonu, sinav, rutin))
        oturum_id = cur.fetchone()[0]

        # Cihaz Kullanımları
        cihaz_sureleri = {
            'Akıllı Telefon': float(row.get('smartphone_usage_hours', 3.5)),
            'Bilgisayar': float(row.get('computer_usage_hours', 4.0)),
            'Tablet': float(row.get('tablet_usage_hours', 0.5))
        }
        for c_adi, sure in cihaz_sureleri.items():
            if sure > 0:
                c_id = cihaz_map[c_adi]
                cur.execute("SELECT 1 FROM Kullanici_Cihazlari WHERE kullanici_id = ? AND cihaz_id = ?", (kullanici_id, c_id))
                if not cur.fetchone():
                    cur.execute("INSERT INTO Kullanici_Cihazlari (kullanici_id, cihaz_id, birincil_cihaz_mi) VALUES (?, ?, ?)", (kullanici_id, c_id, 1 if c_adi == 'Akıllı Telefon' else 0))
                
                cur.execute("""
                    INSERT INTO Cihaz_Kullanim_Detaylari (oturum_id, cihaz_id, kullanim_saati, ekran_acma_sayisi, gunluk_bildirim)
                    VALUES (?, ?, ?, ?, ?)
                """, (oturum_id, c_id, min(sure, 24), int(row.get('phone_unlocks', 50)) if c_adi == 'Akıllı Telefon' else 0, int(row.get('daily_notifications', 80)) if c_adi == 'Akıllı Telefon' else 0))

        # Oturum Aktiviteleri
        akt_sureleri = {
            'Sosyal Medya': int(float(row.get('social_media_hours', 1.5)) * 60),
            'Video İzleme': int(float(row.get('video_streaming_hours', 1.0)) * 60),
            'Oyun': int(float(row.get('gaming_hours', 0.5)) * 60),
            'Üretkenlik': int(float(row.get('productive_app_hours', 2.0)) * 60),
            'Fiziksel Aktivite': int(float(row.get('physical_activity_minutes', 30))),
            'Açık Hava': int(float(row.get('outdoor_time_hours', 1.0)) * 60)
        }
        for a_adi, dk in akt_sureleri.items():
            cur.execute("INSERT INTO Oturum_Aktiviteleri (oturum_id, kategori_id, sure_dakika) VALUES (?, ?, ?)", (oturum_id, akt_map[a_adi], max(dk, 0)))

        # Uyku ve Wellbeing
        cur.execute("""
            INSERT INTO Uyku_Ve_Wellbeing (oturum_id, uyku_suresi_saat, gece_kullanim_saat, wellbeing_skoru, wellbeing_kategorisi, dijital_bagimlilik_skoru, odaklanma_skoru)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (
            oturum_id,
            min(max(float(row.get('sleep_hours', 7.0)), 0), 24),
            max(float(row.get('night_time_usage_hours', 1.0)), 0),
            min(max(float(row.get('wellbeing_score', 65.0)), 0), 100),
            str(row.get('wellbeing_category', 'Orta')),
            min(max(float(row.get('digital_dependency_score', 45.0)), 0), 100),
            min(max(float(row.get('focus_score', 60.0)), 0), 100)
        ))

    conn.commit()
    cur.close()
    conn.close()
    print("kayıtlar başarıyla SQL Server'a aktarıldı!")
except Exception as e:
    print("SQL Server bağlantısı kurulamadı:", e)
    exit(1)