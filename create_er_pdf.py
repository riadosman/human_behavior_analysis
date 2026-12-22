from pathlib import Path

OUT = Path("ER_Diagram.pdf")

tables = {
    "MESLEKLER": ["PK meslek_id : int", "meslek_adi : nvarchar"],
    "EGITIM_SEVIYELERI": ["PK egitim_id : int", "seviye_adi : nvarchar"],
    "KULLANICILAR": [
        "PK kullanici_id : int", "yas : int", "cinsiyet : nvarchar",
        "FK meslek_id : int", "FK egitim_id : int", "calisma_duzeni : nvarchar",
        "uzaktan_calisma : bit", "olusturma_tarihi : datetime2",
    ],
    "GUNLUK_OTURUMLAR": [
        "PK oturum_id : int", "FK kullanici_id : int", "kayit_tarihi : date",
        "hafta_sonu_mu : bit", "sinav_donemi_mi : bit", "rutin_tutarlilik_skoru : decimal",
    ],
    "CIHAZ_TURLERI": ["PK cihaz_id : int", "cihaz_adi : nvarchar"],
    "KULLANICI_CIHAZLARI": ["PK/FK kullanici_id : int", "PK/FK cihaz_id : int", "birincil_cihaz_mi : bit"],
    "CIHAZ_KULLANIM_DETAYLARI": [
        "PK kullanim_id : int", "FK oturum_id : int", "FK cihaz_id : int",
        "kullanim_saati : decimal", "ekran_acma_sayisi : int", "gunluk_bildirim : int",
    ],
    "AKTIVITE_KATEGORILERI": ["PK kategori_id : int", "kategori_adi : nvarchar"],
    "OTURUM_AKTIVITELERI": ["PK aktivite_kayit_id : int", "FK oturum_id : int", "FK kategori_id : int", "sure_dakika : int"],
    "UYKU_VE_WELLBEING": [
        "PK olcum_id : int", "FK oturum_id : int", "uyku_suresi_saat : decimal",
        "gece_kullanim_saat : decimal", "wellbeing_skoru : decimal",
        "wellbeing_kategorisi : nvarchar", "dijital_bagimlilik_skoru : decimal", "odaklanma_skoru : decimal",
    ],
}

relations = [
    ("MESLEKLER", "KULLANICILAR", "meslek_id"),
    ("EGITIM_SEVIYELERI", "KULLANICILAR", "egitim_id"),
    ("KULLANICILAR", "GUNLUK_OTURUMLAR", "kullanici_id"),
    ("KULLANICILAR", "KULLANICI_CIHAZLARI", "kullanici_id"),
    ("CIHAZ_TURLERI", "KULLANICI_CIHAZLARI", "cihaz_id"),
    ("CIHAZ_TURLERI", "CIHAZ_KULLANIM_DETAYLARI", "cihaz_id"),
    ("GUNLUK_OTURUMLAR", "CIHAZ_KULLANIM_DETAYLARI", "oturum_id"),
    ("GUNLUK_OTURUMLAR", "OTURUM_AKTIVITELERI", "oturum_id"),
    ("AKTIVITE_KATEGORILERI", "OTURUM_AKTIVITELERI", "kategori_id"),
    ("GUNLUK_OTURUMLAR", "UYKU_VE_WELLBEING", "oturum_id"),
]

def esc(s):
    return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

def text(x, y, value, size=8, bold=False):
    font = "/F2" if bold else "/F1"
    return f"BT {font} {size} Tf {x:.1f} {y:.1f} Td ({esc(value)}) Tj ET\n"

def line(x1, y1, x2, y2, color=(0.35, 0.48, 0.58), width=0.8):
    r, g, b = color
    return f"{r} {g} {b} RG {width} w {x1} {y1} m {x2} {y2} l S\n"

def box(x, y, w, h, title, fields):
    s = "0.07 0.14 0.23 rg 0.20 0.36 0.50 RG 0.8 w"
    s += f"{x} {y} {w} {h} re B\n"
    s += "0.15 0.38 0.48 rg " + f"{x} {y+h-20} {w} 20 re f\n"
    s += text(x+8, y+h-14, title, 8, True)
    fy = y+h-34
    for field in fields:
        s += text(x+8, fy, field, 6.7)
        fy -= 11
    return s

def page_one():
    s = "0.035 0.07 0.12 rg 0 0 842 595 re f\n"
    s += text(34, 562, "HUMAN BEHAVIOR DATABASE - ENTITY RELATIONSHIP DIAGRAM", 16, True)
    s += text(35, 542, "10 related tables | Primary keys, foreign keys and relationship paths", 9)
    positions = {
        "MESLEKLER": (35, 430, 180, 78), "EGITIM_SEVIYELERI": (35, 310, 180, 78),
        "KULLANICILAR": (260, 390, 205, 125), "GUNLUK_OTURUMLAR": (510, 390, 205, 100),
        "CIHAZ_TURLERI": (35, 150, 180, 78), "KULLANICI_CIHAZLARI": (260, 220, 205, 70),
        "CIHAZ_KULLANIM_DETAYLARI": (510, 245, 205, 92), "AKTIVITE_KATEGORILERI": (35, 35, 180, 78),
        "OTURUM_AKTIVITELERI": (260, 55, 205, 80), "UYKU_VE_WELLBEING": (510, 65, 205, 125),
    }
    for name, fields in tables.items():
        x, y, w, h = positions[name]
        s += box(x, y, w, h, name, fields)
    centers = {k: (x, y, w, h) for k, (x, y, w, h) in positions.items()}
    for parent, child, key in relations:
        x1, y1, w1, h1 = centers[parent]
        x2, y2, w2, h2 = centers[child]
        a = (x1+w1, y1+h1/2); b = (x2, y2+h2/2)
        if a[0] > b[0]: a, b = (x1, y1+h1/2), (x2+w2, y2+h2/2)
        s += line(a[0], a[1], b[0], b[1], (0.35, 0.78, 0.72), 0.65)
    s += text(35, 16, "Legend: PK = Primary Key, FK = Foreign Key. Lines show one-to-many relationships.", 7)
    return s

def page_two():
    s = "0.035 0.07 0.12 rg 0 0 842 595 re f\n"
    s += text(34, 555, "RELATIONSHIP SUMMARY", 18, True)
    s += text(35, 535, "Foreign-key relationships extracted from sql_schema.txt", 9)
    y = 500
    headers = ["PARENT TABLE", "CHILD TABLE", "KEY", "CARDINALITY"]
    xs = [45, 245, 480, 640]
    for x, h in zip(xs, headers): s += text(x, y, h, 8, True)
    s += line(40, y-8, 800, y-8, (0.35, 0.78, 0.72), 1.2)
    y -= 30
    for parent, child, key in relations:
        s += text(xs[0], y, parent, 8)
        s += text(xs[1], y, child, 8)
        s += text(xs[2], y, key, 8)
        s += text(xs[3], y, "1 to many", 8)
        s += line(40, y-8, 800, y-8, (0.20, 0.30, 0.39), 0.45)
        y -= 30
    s += text(45, 150, "DESIGN NOTES", 11, True)
    notes = [
        "Kullanici_Cihazlari is the associative table for the many-to-many user-device relationship.",
        "Gunluk_Oturumlar is the central session table for device, activity and wellbeing records.",
        "Reference tables include Meslekler, Egitim_Seviyeleri, Cihaz_Turleri and Aktivite_Kategorileri.",
        "The diagram represents the fields and foreign keys documented in sql_schema.txt.",
    ]
    y = 128
    for n in notes:
        s += text(55, y, "- " + n, 8)
        y -= 20
    return s

def make_pdf():
    pages = [page_one(), page_two()]
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>"]
    for content in pages:
        stream = content.encode("latin-1")
        page_number = len(objects) + 1
        content_number = page_number + 1
        objects.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 7 0 R /F2 8 0 R >> >> /Contents {content_number} 0 R >>".encode())
        objects.append(b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"endstream")
    objects.extend([b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"])
    pdf = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for i, obj in enumerate(objects, 1):
        offsets.append(len(pdf)); pdf.extend(f"{i} 0 obj\n".encode()); pdf.extend(obj); pdf.extend(b"\nendobj\n")
    xref = len(pdf); pdf.extend(f"xref\n0 {len(objects)+1}\n0000000000 65535 f \n".encode())
    for off in offsets[1:]: pdf.extend(f"{off:010d} 00000 n \n".encode())
    pdf.extend(f"trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    OUT.write_bytes(pdf)

make_pdf()
