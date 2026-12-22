const express = require("express");
const cors = require("cors");
const sql = require("mssql/msnodesqlv8");

const app = express();
app.use(cors());
app.use(express.json());
// ===============================
// IN-MEMORY CACHE
// ===============================

const cache = new Map();

function cacheMiddleware(duration = 60 * 1000) {
  return (req, res, next) => {
    if (req.method !== "GET") {
      return next();
    }

    // originalUrl includes the query string, so every filter combination
    // gets its own cache entry.
    const key = req.originalUrl;

    const cached = cache.get(key);

    // Check if cached data exists and is valid
    if (cached && Date.now() < cached.expiresAt) {
      console.log("CACHE HIT:", key);

      res.set("X-Cache", "HIT");

      return res.json(cached.data);
    }

    // Remove expired cache
    if (cached) {
      cache.delete(key);
    }

    console.log("CACHE MISS:", key);

    const originalJson = res.json.bind(res);

    // Save successful response in cache
    res.json = (data) => {
      if (res.statusCode < 400) {
        cache.set(key, {
          data: data,
          expiresAt: Date.now() + duration,
        });
      }

      res.set("X-Cache", "MISS");

      return originalJson(data);
    };

    next();
  };
}

const dbConfig = {
  connectionString:
    "Driver={ODBC Driver 17 for SQL Server};Server=np:\\\\.\\pipe\\sql\\query;Database=HumanBehaviorDB;Trusted_Connection=yes;Encrypt=yes;TrustServerCertificate=yes;",

  connectionTimeout: 30000,
  requestTimeout: 60000,
};

// Bağlantı Havuzu (Pool) Başlatma
let poolPromise = sql
  .connect(dbConfig)
  .then((pool) => {
    console.log("SQL Server bağlantısı başarılı!");
    return pool;
  })
  .catch((err) => {
    console.error("SQL Server bağlantı hatası:", err);
  });

// ===============================
// DASHBOARD FİLTRELERİ (ORTAK)
// ===============================
// Query string: startDate, endDate, ageGroup, gender, job
// Tüm dashboard endpoint'leri aynı doğrulama ve aynı SQL filtresini kullanır.

const AGE_RANGES = {
  "18-24": { min: 18, max: 24 },
  "25-34": { min: 25, max: 34 },
  "35-44": { min: 35, max: 44 },
  "45+": { min: 45, max: null },
};

function isValidDate(value) {
  if (value === undefined || value === "") return true;

  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value)
  );
}

// Express middleware: validates the query string and stores the result
// in req.filters. Invalid input never reaches the cache or the database.
function dashboardFilters(req, res, next) {
  const { startDate, endDate, ageGroup, gender, job } = req.query;

  if (!isValidDate(startDate) || !isValidDate(endDate)) {
    return res.status(400).json({ error: "Geçersiz tarih formatı." });
  }

  if (startDate && endDate && startDate > endDate) {
    return res.status(400).json({
      error: "Başlangıç tarihi bitiş tarihinden sonra olamaz.",
    });
  }

  if (
    ageGroup &&
    (typeof ageGroup !== "string" ||
      !Object.prototype.hasOwnProperty.call(AGE_RANGES, ageGroup))
  ) {
    return res.status(400).json({ error: "Geçersiz yaş grubu." });
  }

  const jobId = job ? Number(job) : null;

  if (job && (!Number.isInteger(jobId) || jobId <= 0)) {
    return res.status(400).json({ error: "Geçersiz meslek seçimi." });
  }

  // Değerler /api/dashboard/filter-options'tan (DISTINCT cinsiyet) geldiği için
  // sabit liste yok; değer zaten parametre olarak bağlanıyor.
  if (gender && (typeof gender !== "string" || gender.length > 50)) {
    return res.status(400).json({ error: "Geçersiz cinsiyet seçimi." });
  }

  req.filters = {
    startDate: startDate || null,
    endDate: endDate || null,
    ageMin: ageGroup ? AGE_RANGES[ageGroup].min : null,
    ageMax: ageGroup ? AGE_RANGES[ageGroup].max : null,
    gender: gender || null,
    jobId,
  };

  next();
}

// Creates a request with all filter parameters bound.
// msnodesqlv8 is unreliable with sql.Date + string/null, so dates are sent
// as text and CAST to DATE inside the SQL.
function createFilteredRequest(pool, filters) {
  const request = pool.request();

  request.input("startDate", sql.VarChar(10), filters.startDate);
  request.input("endDate", sql.VarChar(10), filters.endDate);
  request.input("ageMin", sql.Int, filters.ageMin);
  request.input("ageMax", sql.Int, filters.ageMax);
  request.input("gender", sql.NVarChar(50), filters.gender);
  request.input("job", sql.Int, filters.jobId);

  return request;
}

// Date conditions: expects the Gunluk_Oturumlar table aliased as "go".
const DATE_FILTER_SQL = `
  (@startDate IS NULL OR go.kayit_tarihi >= CAST(@startDate AS DATE))
  AND (
    @endDate IS NULL
    OR go.kayit_tarihi < DATEADD(DAY, 1, CAST(@endDate AS DATE))
  )`;

// User conditions: expects the Kullanicilar table aliased as "k".
const USER_FILTER_SQL = `
  (@ageMin IS NULL OR k.yas >= @ageMin)
  AND (@ageMax IS NULL OR k.yas <= @ageMax)
  AND (@gender IS NULL OR k.cinsiyet = @gender)
  AND (@job IS NULL OR k.meslek_id = @job)`;

// "FS" = filtered sessions. Every chart joins this CTE on oturum_id,
// so a filter only has to be written once.
// Usage: `WITH ${FILTERED_SESSIONS_CTE} SELECT ...`
// (or `WITH ${FILTERED_SESSIONS_CTE}, OtherCte AS (...) SELECT ...`)
const FILTERED_SESSIONS_CTE = `
  FS AS (
    SELECT go.oturum_id, go.kullanici_id, go.kayit_tarihi, k.meslek_id
    FROM Gunluk_Oturumlar go
    JOIN Kullanicilar k ON k.kullanici_id = go.kullanici_id
    WHERE ${DATE_FILTER_SQL}
      AND ${USER_FILTER_SQL}
  )`;

// 1. ENDPOINT: Ana Dashboard KPI Kartları (5 Adet)
app.get(
  "/api/kpis",
  dashboardFilters,
  cacheMiddleware(60 * 1000),
  async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await createFilteredRequest(pool, req.filters).query(`
        WITH ${FILTERED_SESSIONS_CTE}
        SELECT
          (SELECT COUNT(*)
             FROM Kullanicilar k
            WHERE ${USER_FILTER_SQL}
              AND (
                (@startDate IS NULL AND @endDate IS NULL)
                OR EXISTS (
                  SELECT 1
                    FROM Gunluk_Oturumlar go
                   WHERE go.kullanici_id = k.kullanici_id
                     AND ${DATE_FILTER_SQL}
                )
              )
          ) AS toplam_kullanici,

          (SELECT ROUND(AVG(uw.uyku_suresi_saat), 2)
             FROM FS
             JOIN Uyku_Ve_Wellbeing uw ON uw.oturum_id = FS.oturum_id
          ) AS ort_uyku,

          (SELECT ROUND(AVG(uw.wellbeing_skoru), 2)
             FROM FS
             JOIN Uyku_Ve_Wellbeing uw ON uw.oturum_id = FS.oturum_id
          ) AS ort_wellbeing,

          (SELECT TOP 1 ak.kategori_adi
             FROM Oturum_Aktiviteleri oa
             JOIN Aktivite_Kategorileri ak ON oa.kategori_id = ak.kategori_id
             JOIN FS ON FS.oturum_id = oa.oturum_id
            GROUP BY ak.kategori_adi
            ORDER BY SUM(oa.sure_dakika) DESC
          ) AS baskin_aktivite,

          (SELECT COUNT(*)
             FROM FS
             JOIN Uyku_Ve_Wellbeing uw ON uw.oturum_id = FS.oturum_id
            WHERE uw.dijital_bagimlilik_skoru >= 80
          ) AS yuksek_bagimlilik
      `);
      res.json(result.recordset[0]);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  },
);

// 2. ENDPOINT: Grafik 1 - Mesleklere Göre Ortalama Wellbeing Skoru
app.get(
  "/api/charts/wellbeing-by-job",
  dashboardFilters,
  cacheMiddleware(5 * 60 * 1000),
  async (req, res) => {
    try {
      const pool = await poolPromise;
      const result = await createFilteredRequest(pool, req.filters).query(`
        WITH ${FILTERED_SESSIONS_CTE}
        SELECT m.meslek_adi, ROUND(AVG(uw.wellbeing_skoru), 2) AS ort_skor
        FROM FS
        JOIN Meslekler m ON m.meslek_id = FS.meslek_id
        JOIN Uyku_Ve_Wellbeing uw ON uw.oturum_id = FS.oturum_id
        GROUP BY m.meslek_adi
        ORDER BY ort_skor DESC
      `);
      res.json(
        result.recordset.map((r) => ({
          meslek_adi: r.meslek_adi,
          ort_skor: Number(r.ort_skor),
        })),
      );
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  },
);

// 3. HAZIR ANALİZ SORGULARI SÖZLÜĞÜ (SQL Analiz Paneli İçin)
// Not: Bunlar sabit analiz sorgularıdır; dashboard filtrelerinden etkilenmez.
const HAZIR_SORGULAR = {
  1: {
    ad: "6 Saatten Az Uyuyanların Meslek Bazlı Dijital Bağımlılık Ortalaması",
    teknik: "INNER JOIN, GROUP BY, HAVING",
    sql: `SELECT m.meslek_adi AS Meslek, COUNT(*) AS Kisi_Sayisi, ROUND(AVG(uw.dijital_bagimlilik_skoru), 2) AS Ort_Bagimlilik
    FROM Kullanicilar k
    JOIN Meslekler m ON k.meslek_id = m.meslek_id
    JOIN Gunluk_Oturumlar go ON k.kullanici_id = go.kullanici_id
    JOIN Uyku_Ve_Wellbeing uw ON go.oturum_id = uw.oturum_id
    WHERE uw.uyku_suresi_saat < 6
    GROUP BY m.meslek_adi
    HAVING COUNT(*) > 50
    ORDER BY Ort_Bagimlilik DESC;`,
  },
  2: {
    ad: "Kendi Yaş Grubunun Ortalamasından Yüksek Wellbeing Skoruna Sahip İlk 20 Kullanıcı",
    teknik: "Correlated Subquery, INNER JOIN",
    sql: `SELECT TOP 20 k.kullanici_id, k.yas, uw.wellbeing_skoru
    FROM Kullanicilar k
    JOIN Gunluk_Oturumlar go ON k.kullanici_id = go.kullanici_id
    JOIN Uyku_Ve_Wellbeing uw ON go.oturum_id = uw.oturum_id
    WHERE uw.wellbeing_skoru > (
        SELECT AVG(uw2.wellbeing_skoru)
        FROM Kullanicilar k2
        JOIN Gunluk_Oturumlar go2 ON k2.kullanici_id = go2.kullanici_id
        JOIN Uyku_Ve_Wellbeing uw2 ON go2.oturum_id = uw2.oturum_id
        WHERE k2.yas = k.yas
    )
    ORDER BY uw.wellbeing_skoru DESC;`,
  },
};

// 4. ENDPOINT: Hazır Analiz Sorgusunu Çalıştırma
app.get("/api/run-query/:id", async (req, res) => {
  const sorgu = HAZIR_SORGULAR[req.params.id];
  if (!sorgu) {
    return res.status(404).json({ error: "Sorgu bulunamadı" });
  }

  try {
    const pool = await poolPromise;
    const result = await pool.request().query(sorgu.sql);
    res.json({
      ad: sorgu.ad,
      teknik: sorgu.teknik,
      sql: sorgu.sql,
      kayit_sayisi: result.recordset.length,
      data: result.recordset,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Hazır sorguların listesini döndürür.
app.get("/api/queries", (req, res) => {
  const queries = Object.entries(HAZIR_SORGULAR).map(([id, sorgu]) => ({
    id,
    ad: sorgu.ad,
    teknik: sorgu.teknik,
  }));

  res.json(queries);
});

// Günlük Uyku Süresi ve Gece Kullanım Trendi
app.get(
  "/api/wellbeing/sleep-trend",
  dashboardFilters,
  cacheMiddleware(5 * 60 * 1000),
  async (req, res) => {
    try {
      const pool = await poolPromise;

      const result = await createFilteredRequest(pool, req.filters).query(`
        WITH ${FILTERED_SESSIONS_CTE}
        SELECT
          CAST(FS.kayit_tarihi AS DATE) AS tarih,
          ROUND(AVG(uw.uyku_suresi_saat), 2) AS ort_uyku,
          ROUND(AVG(uw.gece_kullanim_saat), 2) AS ort_gece_kullanim
        FROM FS
        JOIN Uyku_Ve_Wellbeing uw ON uw.oturum_id = FS.oturum_id
        GROUP BY CAST(FS.kayit_tarihi AS DATE)
        ORDER BY tarih ASC;
      `);

      const records = result.recordset;

      res.json(
        records.map((row) => ({
          tarih: new Date(row.tarih).toISOString().split("T")[0],
          ort_uyku: Number(row.ort_uyku),
          ort_gece_kullanim: Number(row.ort_gece_kullanim),
        })),
      );
    } catch (error) {
      console.error(error);

      res.status(500).json({
        error: "Uyku ve gece kullanım verileri alınamadı.",
      });
    }
  },
);

// Aktivite Türlerinin Zaman Dağılımı (%)
app.get(
  "/api/charts/activity-share",
  dashboardFilters,
  cacheMiddleware(5 * 60 * 1000),
  async (req, res) => {
    try {
      const pool = await poolPromise;

      const result = await createFilteredRequest(pool, req.filters).query(`
        WITH ${FILTERED_SESSIONS_CTE},

        AktiviteSureleri AS (
          SELECT
            ak.kategori_adi AS aktivite,
            SUM(CAST(oa.sure_dakika AS FLOAT)) AS toplam_dakika
          FROM Oturum_Aktiviteleri oa
          JOIN Aktivite_Kategorileri ak
            ON oa.kategori_id = ak.kategori_id
          JOIN FS
            ON FS.oturum_id = oa.oturum_id
          GROUP BY ak.kategori_adi
        ),

        UykuSureleri AS (
          SELECT
            'Uyku' AS aktivite,
            SUM(CAST(uw.uyku_suresi_saat AS FLOAT) * 60) AS toplam_dakika
          FROM FS
          JOIN Uyku_Ve_Wellbeing uw
            ON FS.oturum_id = uw.oturum_id
        ),

        TumAktiviteler AS (
          SELECT aktivite, toplam_dakika FROM AktiviteSureleri
          UNION ALL
          SELECT aktivite, toplam_dakika FROM UykuSureleri
        ),

        Toplamlar AS (
          SELECT aktivite, SUM(toplam_dakika) AS toplam_dakika
          FROM TumAktiviteler
          GROUP BY aktivite
        )

        SELECT
          aktivite,
          ROUND(toplam_dakika, 2) AS toplam_dakika,
          ROUND(
            toplam_dakika /
            NULLIF(SUM(toplam_dakika) OVER(), 0) * 100,
            2
          ) AS yuzde
        FROM Toplamlar
        WHERE toplam_dakika > 0
        ORDER BY toplam_dakika DESC;
      `);

      res.json({
        labels: result.recordset.map((row) => row.aktivite),
        values: result.recordset.map((row) => Number(row.yuzde)),
        durations: result.recordset.map((row) => Number(row.toplam_dakika)),
      });
    } catch (error) {
      console.error("Activity share error:", error);

      res.status(500).json({
        error: "Aktivite dağılımı verileri alınamadı.",
      });
    }
  },
);

// Ekran Süresi vs. Dijital Bağımlılık Skoru
app.get(
  "/api/charts/screen-addiction",
  dashboardFilters,
  cacheMiddleware(5 * 60 * 1000),
  async (req, res) => {
    try {
      const pool = await poolPromise;

      const result = await createFilteredRequest(pool, req.filters).query(`
        WITH ${FILTERED_SESSIONS_CTE},

        SessionData AS (
          SELECT
            FS.oturum_id,
            SUM(cud.kullanim_saati) AS ekran_suresi,
            MAX(uw.dijital_bagimlilik_skoru) AS bagimlilik_skoru
          FROM FS
          JOIN Cihaz_Kullanim_Detaylari cud
            ON FS.oturum_id = cud.oturum_id
          JOIN Uyku_Ve_Wellbeing uw
            ON FS.oturum_id = uw.oturum_id
          WHERE uw.dijital_bagimlilik_skoru IS NOT NULL
          GROUP BY FS.oturum_id
        ),

        GroupedData AS (
          SELECT
            FLOOR(ekran_suresi * 2) / 2.0 AS ekran_araligi,
            AVG(bagimlilik_skoru) AS ort_bagimlilik,
            COUNT(*) AS oturum_sayisi
          FROM SessionData
          GROUP BY FLOOR(ekran_suresi * 2) / 2.0
        )

        SELECT
          ekran_araligi,
          ROUND(ort_bagimlilik, 2) AS ort_bagimlilik,
          oturum_sayisi
        FROM GroupedData
        ORDER BY ekran_araligi;
      `);

      res.json({
        points: result.recordset.map((row) => ({
          x: Number(row.ekran_araligi),
          y: Number(row.ort_bagimlilik),
          count: Number(row.oturum_sayisi),
        })),
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({
        error: "Grafik verileri alınamadı.",
      });
    }
  },
);

// Aktivite Kategorilerine Göre Davranış Yoğunluğu
app.get(
  "/api/charts/activity-heatmap",
  dashboardFilters,
  cacheMiddleware(5 * 60 * 1000),
  async (req, res) => {
    try {
      const pool = await poolPromise;

      const result = await createFilteredRequest(pool, req.filters).query(`
        WITH ${FILTERED_SESSIONS_CTE}
        SELECT
          ak.kategori_adi AS aktivite,
          ((DATEDIFF(DAY, '19000101', FS.kayit_tarihi) % 7 + 7) % 7) + 1 AS gun_no,
          SUM(oa.sure_dakika) AS toplam_sure
        FROM Oturum_Aktiviteleri oa
        INNER JOIN Aktivite_Kategorileri ak
          ON oa.kategori_id = ak.kategori_id
        INNER JOIN FS
          ON oa.oturum_id = FS.oturum_id
        GROUP BY
          ak.kategori_adi,
          ((DATEDIFF(DAY, '19000101', FS.kayit_tarihi) % 7 + 7) % 7) + 1
        ORDER BY
          gun_no,
          ak.kategori_adi;
      `);

      const dayNames = [
        "Pazartesi",
        "Salı",
        "Çarşamba",
        "Perşembe",
        "Cuma",
        "Cumartesi",
        "Pazar",
      ];

      res.json({
        days: dayNames,

        activities: [...new Set(result.recordset.map((row) => row.aktivite))],

        records: result.recordset.map((row) => ({
          activity: row.aktivite,
          day: Number(row.gun_no) - 1,
          minutes: Number(row.toplam_sure),
        })),
      });
    } catch (error) {
      console.error("Activity heatmap error:", error);

      res.status(500).json({
        error: "Aktivite heatmap verileri alınamadı.",
      });
    }
  },
);

app.get(
  "/api/dashboard/filter-options",
  cacheMiddleware(5 * 60 * 1000),
  async (req, res) => {
    try {
      const pool = await poolPromise;

      const [genders, jobs] = await Promise.all([
        pool.request().query(`
                SELECT DISTINCT cinsiyet
                FROM Kullanicilar
                ORDER BY cinsiyet;
            `),

        pool.request().query(`
                SELECT meslek_id, meslek_adi
                FROM Meslekler
                ORDER BY meslek_adi;
            `),
      ]);

      res.json({
        genders: genders.recordset.map((row) => row.cinsiyet),
        jobs: jobs.recordset.map((row) => ({
          id: row.meslek_id,
          name: row.meslek_adi,
        })),
      });
    } catch (error) {
      console.error("Filter options error:", error);

      res.status(500).json({
        error: "Filtre seçenekleri alınamadı.",
      });
    }
  },
);

///////// Sql paneli icin kodlar

const SQL_QUERIES = {
  // 1. CREATE
  create_analysis_table: {
    title: "Analiz Tablosu Oluşturma",
    sql: `
      CREATE TABLE Dijital_Kullanim_Analizi (
        analiz_id INT IDENTITY(1,1) PRIMARY KEY,
        kullanici_id INT NOT NULL,
        toplam_kullanim_saati DECIMAL(8,2),
        analiz_tarihi DATE DEFAULT GETDATE()
      );
    `,
  },

  create_temp_table: {
    title: "Geçici Analiz Tablosu",
    sql: `
      SELECT
        g.kullanici_id,
        SUM(c.kullanim_saati) AS toplam_saat,
        SUM(c.gunluk_bildirim) AS bildirim_sayisi
      INTO #Yuksek_Kullanim
      FROM Gunluk_Oturumlar g
      INNER JOIN Cihaz_Kullanim_Detaylari c
        ON g.oturum_id = c.oturum_id
      GROUP BY g.kullanici_id;

      SELECT * FROM #Yuksek_Kullanim;

      DROP TABLE #Yuksek_Kullanim;
    `,
  },

  // 2. SELECT
  user_profiles: {
    title: "Kullanıcı Profilleri",
    sql: `
      SELECT
        kullanici_id,
        yas,
        cinsiyet,
        calisma_duzeni,
        uzaktan_calisma
      FROM Kullanicilar;
    `,
  },

  sleep_wellbeing: {
    title: "Uyku ve İyi Oluş Verileri",
    sql: `
      SELECT
        oturum_id,
        uyku_suresi_saat,
        gece_kullanim_saat,
        wellbeing_skoru,
        odaklanma_skoru
      FROM Uyku_Ve_Wellbeing
      ORDER BY wellbeing_skoru DESC;
    `,
  },

  // 3. WHERE
  remote_workers: {
    title: "Uzaktan Çalışan Kullanıcılar",
    sql: `
      SELECT *
      FROM Kullanicilar
      WHERE uzaktan_calisma = 1;
    `,
  },

  low_sleep_sessions: {
    title: "Düşük Uyku Süreli Oturumlar",
    sql: `
      SELECT
        oturum_id,
        uyku_suresi_saat,
        wellbeing_skoru
      FROM Uyku_Ve_Wellbeing
      WHERE uyku_suresi_saat < 6;
    `,
  },

  // 4. LIKE
  jobs_search: {
    title: "Meslek İsmi Arama",
    sql: `
      SELECT *
      FROM Meslekler
      WHERE meslek_adi LIKE N'%m%';
    `,
  },

  wellbeing_category_search: {
    title: "İyi Oluş Kategorisi Arama",
    sql: `
      SELECT DISTINCT wellbeing_kategorisi
      FROM Uyku_Ve_Wellbeing
      WHERE wellbeing_kategorisi LIKE N'%yüksek%';
    `,
  },

  // 5. AGGREGATE FUNCTIONS
  user_age_statistics: {
    title: "Kullanıcı Yaş İstatistikleri",
    sql: `
      SELECT
        COUNT(*) AS toplam_kullanici,
        AVG(CAST(yas AS DECIMAL(10,2))) AS ortalama_yas,
        MIN(yas) AS minimum_yas,
        MAX(yas) AS maksimum_yas
      FROM Kullanicilar;
    `,
  },

  device_usage_statistics: {
    title: "Cihaz Kullanım İstatistikleri",
    sql: `
      SELECT
        SUM(kullanim_saati) AS toplam_kullanim_saati,
        AVG(kullanim_saati) AS ortalama_kullanim,
        MAX(kullanim_saati) AS maksimum_kullanim,
        SUM(ekran_acma_sayisi) AS toplam_ekran_acma,
        SUM(gunluk_bildirim) AS toplam_bildirim
      FROM Cihaz_Kullanim_Detaylari;
    `,
  },

  // 6. CASE / ORDER BY / DISTINCT
  age_groups: {
    title: "Yaş Gruplarına Göre Sınıflandırma",
    sql: `
      SELECT
        kullanici_id,
        yas,
        CASE
          WHEN yas < 18 THEN N'18 yaş altı'
          WHEN yas BETWEEN 18 AND 24 THEN N'18-24'
          WHEN yas BETWEEN 25 AND 34 THEN N'25-34'
          WHEN yas BETWEEN 35 AND 44 THEN N'35-44'
          ELSE N'45 ve üzeri'
        END AS yas_grubu
      FROM Kullanicilar;
    `,
  },

  sleep_ranking: {
    title: "Uyku Süresine Göre Sıralama",
    sql: `
      SELECT
        oturum_id,
        uyku_suresi_saat,
        wellbeing_skoru
      FROM Uyku_Ve_Wellbeing
      ORDER BY
        uyku_suresi_saat DESC,
        wellbeing_skoru DESC;
    `,
  },

  distinct_devices: {
    title: "Benzersiz Cihaz Türleri",
    sql: `
      SELECT DISTINCT cihaz_adi
      FROM Cihaz_Turleri
      ORDER BY cihaz_adi;
    `,
  },

  // 7. GROUP BY
  users_by_gender: {
    title: "Cinsiyete Göre Kullanıcı Dağılımı",
    sql: `
      SELECT
        cinsiyet,
        COUNT(*) AS kullanici_sayisi,
        AVG(CAST(yas AS DECIMAL(10,2))) AS ortalama_yas
      FROM Kullanicilar
      GROUP BY cinsiyet;
    `,
  },

  usage_by_device: {
    title: "Cihaz Türlerine Göre Kullanım",
    sql: `
      SELECT
        ct.cihaz_adi,
        COUNT(*) AS kullanim_kaydi,
        SUM(ck.kullanim_saati) AS toplam_kullanim_saati,
        AVG(ck.kullanim_saati) AS ortalama_kullanim
      FROM Cihaz_Kullanim_Detaylari ck
      INNER JOIN Cihaz_Turleri ct
        ON ck.cihaz_id = ct.cihaz_id
      GROUP BY ct.cihaz_adi
      ORDER BY toplam_kullanim_saati DESC;
    `,
  },

  // 8. HAVING
  high_usage_devices: {
    title: "Yüksek Kullanımlı Cihazlar",
    sql: `
      SELECT
        cihaz_id,
        AVG(kullanim_saati) AS ortalama_kullanim
      FROM Cihaz_Kullanim_Detaylari
      GROUP BY cihaz_id
      HAVING AVG(kullanim_saati) > 3;
    `,
  },

  jobs_with_many_users: {
    title: "Kullanıcı Sayısı Yüksek Meslekler",
    sql: `
      SELECT
        m.meslek_adi,
        COUNT(k.kullanici_id) AS kullanici_sayisi
      FROM Meslekler m
      INNER JOIN Kullanicilar k
        ON m.meslek_id = k.meslek_id
      GROUP BY m.meslek_adi
      HAVING COUNT(k.kullanici_id) >= 5;
    `,
  },

  // 9. JOIN
  user_job_education: {
    title: "Kullanıcı Meslek ve Eğitim Bilgileri",
    sql: `
      SELECT
        k.kullanici_id,
        k.yas,
        k.cinsiyet,
        m.meslek_adi,
        e.seviye_adi
      FROM Kullanicilar k
      INNER JOIN Meslekler m
        ON k.meslek_id = m.meslek_id
      INNER JOIN Egitim_Seviyeleri e
        ON k.egitim_id = e.egitim_id;
    `,
  },

  user_sleep_sessions: {
    title: "Kullanıcı Uyku ve Oturum Bilgileri",
    sql: `
      SELECT
        k.kullanici_id,
        g.kayit_tarihi,
        u.uyku_suresi_saat,
        u.gece_kullanim_saat,
        u.wellbeing_skoru
      FROM Kullanicilar k
      INNER JOIN Gunluk_Oturumlar g
        ON k.kullanici_id = g.kullanici_id
      INNER JOIN Uyku_Ve_Wellbeing u
        ON g.oturum_id = u.oturum_id;
    `,
  },

  user_devices: {
    title: "Kullanıcı ve Cihaz İlişkileri",
    sql: `
      SELECT
        k.kullanici_id,
        ct.cihaz_adi,
        kc.birincil_cihaz_mi
      FROM Kullanicilar k
      INNER JOIN Kullanici_Cihazlari kc
        ON k.kullanici_id = kc.kullanici_id
      INNER JOIN Cihaz_Turleri ct
        ON kc.cihaz_id = ct.cihaz_id;
    `,
  },

  session_activities: {
    title: "Oturum Aktivite Analizi",
    sql: `
      SELECT
        g.oturum_id,
        g.kullanici_id,
        ak.kategori_adi,
        oa.sure_dakika
      FROM Gunluk_Oturumlar g
      INNER JOIN Oturum_Aktiviteleri oa
        ON g.oturum_id = oa.oturum_id
      INNER JOIN Aktivite_Kategorileri ak
        ON oa.kategori_id = ak.kategori_id;
    `,
  },

  // 10. SUBQUERIES
  above_average_dependency: {
    title: "Ortalamanın Üzerinde Dijital Bağımlılık",
    sql: `
      SELECT
        oturum_id,
        dijital_bagimlilik_skoru,
        wellbeing_skoru
      FROM Uyku_Ve_Wellbeing
      WHERE dijital_bagimlilik_skoru > (
        SELECT AVG(dijital_bagimlilik_skoru)
        FROM Uyku_Ve_Wellbeing
      );
    `,
  },

  most_devices_users: {
    title: "En Fazla Cihaza Sahip Kullanıcılar",
    sql: `
      SELECT
        kullanici_id,
        COUNT(*) AS cihaz_sayisi
      FROM Kullanici_Cihazlari
      GROUP BY kullanici_id
      HAVING COUNT(*) = (
        SELECT MAX(cihaz_sayisi)
        FROM (
          SELECT COUNT(*) AS cihaz_sayisi
          FROM Kullanici_Cihazlari
          GROUP BY kullanici_id
        ) AS cihaz_istatistikleri
      );
    `,
  },

  // 11. VIEW
  create_user_behavior_view: {
    title: "Dijital Davranış Görünümü Oluşturma",
    sql: `
      CREATE OR ALTER VIEW vw_Kullanici_Dijital_Davranis AS
      SELECT
        k.kullanici_id,
        k.yas,
        k.cinsiyet,
        m.meslek_adi,
        g.kayit_tarihi,
        u.uyku_suresi_saat,
        u.gece_kullanim_saat,
        u.wellbeing_skoru,
        u.dijital_bagimlilik_skoru,
        u.odaklanma_skoru
      FROM Kullanicilar k
      INNER JOIN Meslekler m
        ON k.meslek_id = m.meslek_id
      INNER JOIN Gunluk_Oturumlar g
        ON k.kullanici_id = g.kullanici_id
      INNER JOIN Uyku_Ve_Wellbeing u
        ON g.oturum_id = u.oturum_id;
    `,
  },

  analyze_user_behavior_view: {
    title: "Dijital Davranış Görünümünü Analiz Etme",
    sql: `
      SELECT
        meslek_adi,
        COUNT(*) AS toplam_oturum,
        AVG(uyku_suresi_saat) AS ortalama_uyku,
        AVG(gece_kullanim_saat) AS ortalama_gece_kullanimi,
        AVG(wellbeing_skoru) AS ortalama_wellbeing
      FROM vw_Kullanici_Dijital_Davranis
      GROUP BY meslek_adi
      ORDER BY ortalama_wellbeing DESC;
    `,
  },

  // 12. ADVANCED SQL
  weekend_comparison: {
    title: "Hafta İçi ve Hafta Sonu Karşılaştırması",
    sql: `
      SELECT
        hafta_sonu_mu,
        COUNT(*) AS toplam_oturum,
        AVG(rutin_tutarlilik_skoru) AS ortalama_rutin
      FROM Gunluk_Oturumlar
      GROUP BY hafta_sonu_mu;
    `,
  },

  activity_duration: {
    title: "Aktivite Kategorilerine Göre Süre",
    sql: `
      SELECT
        ak.kategori_adi,
        COUNT(oa.aktivite_kayit_id) AS aktivite_sayisi,
        SUM(oa.sure_dakika) AS toplam_sure,
        AVG(oa.sure_dakika) AS ortalama_sure
      FROM Aktivite_Kategorileri ak
      INNER JOIN Oturum_Aktiviteleri oa
        ON ak.kategori_id = oa.kategori_id
      GROUP BY ak.kategori_adi
      ORDER BY toplam_sure DESC;
    `,
  },

  users_without_sessions: {
    title: "Hiç Oturumu Olmayan Kullanıcılar",
    sql: `
      SELECT
        k.kullanici_id,
        k.yas,
        k.cinsiyet
      FROM Kullanicilar k
      LEFT JOIN Gunluk_Oturumlar g
        ON k.kullanici_id = g.kullanici_id
      WHERE g.oturum_id IS NULL;
    `,
  },

  low_sleep_users: {
    title: "Düşük Uyku Süreli Kullanıcılar",
    sql: `
      SELECT
        k.kullanici_id,
        k.yas,
        k.cinsiyet
      FROM Kullanicilar k
      WHERE EXISTS (
        SELECT 1
        FROM Gunluk_Oturumlar g
        INNER JOIN Uyku_Ve_Wellbeing u
          ON g.oturum_id = u.oturum_id
        WHERE g.kullanici_id = k.kullanici_id
          AND u.uyku_suresi_saat < 6
      );
    `,
  },

  exam_focus_analysis: {
    title: "Sınav Dönemi Odaklanma Analizi",
    sql: `
      SELECT
        k.meslek_id,
        m.meslek_adi,
        COUNT(DISTINCT k.kullanici_id) AS kullanici_sayisi,
        AVG(u.odaklanma_skoru) AS ortalama_odaklanma,
        AVG(u.uyku_suresi_saat) AS ortalama_uyku
      FROM Kullanicilar k
      INNER JOIN Meslekler m
        ON k.meslek_id = m.meslek_id
      INNER JOIN Gunluk_Oturumlar g
        ON k.kullanici_id = g.kullanici_id
      INNER JOIN Uyku_Ve_Wellbeing u
        ON g.oturum_id = u.oturum_id
      WHERE g.sinav_donemi_mi = 1
      GROUP BY k.meslek_id, m.meslek_adi
      ORDER BY ortalama_odaklanma DESC;
    `,
  },
};

app.post("/api/sql/execute", async (req, res) => {
  try {
    const { query_id } = req.body;

    // Validate query ID
    const selectedQuery = SQL_QUERIES[query_id];

    if (!selectedQuery) {
      return res.status(400).json({
        error: "Geçersiz sorgu ID'si.",
      });
    }

    // Execute fixed SQL query
    const pool = await poolPromise;

    const result = await pool.request().query(selectedQuery.sql);

    // Extract column names
    const columns =
      result.recordset.length > 0
        ? Object.keys(result.recordset[0])
        : result.recordset.columns
          ? Object.keys(result.recordset.columns)
          : [];

    res.json({
      success: true,
      query_id,
      title: selectedQuery.title,
      columns,
      rows: result.recordset,
      record_count: result.recordset.length,
    });
  } catch (error) {
    console.error("SQL Analysis Error:", error);

    res.status(500).json({
      success: false,
      error: "SQL sorgusu çalıştırılamadı.",
    });
  }
});

//////// CRUD işlemleri için örnek endpointler

/* =========================================
   CRUD CONFIGURATION
========================================= */

// Make sure you already have:
// const sql = require("mssql");
// const poolPromise = ...

const CRUD_TABLES = {
  Kullanicilar: {
    tableName: "[dbo].[Kullanicilar]",
    primaryKey: "kullanici_id",

    fields: {
      yas: {
        type: sql.Int,
        required: true,
      },
      cinsiyet: {
        type: sql.NVarChar(50),
        required: true,
      },
      meslek_id: {
        type: sql.Int,
        required: true,
      },
      egitim_id: {
        type: sql.Int,
        required: true,
      },
      calisma_duzeni: {
        type: sql.NVarChar(100),
      },
      uzaktan_calisma: {
        type: sql.Bit,
      },
      olusturma_tarihi: {
        type: sql.DateTime2,
        isDateTime: true,
        omitNullOnInsert: true,
      },
    },

    searchable: [
      "kullanici_id",
      "yas",
      "cinsiyet",
      "meslek_id",
      "egitim_id",
      "calisma_duzeni",
    ],
  },

  Gunluk_Oturumlar: {
    tableName: "[dbo].[Gunluk_Oturumlar]",
    primaryKey: "oturum_id",

    fields: {
      kullanici_id: {
        type: sql.Int,
        required: true,
      },
      kayit_tarihi: {
        type: sql.Date,
        isDate: true,
        required: true,
      },
      hafta_sonu_mu: {
        type: sql.Bit,
      },
      sinav_donemi_mi: {
        type: sql.Bit,
      },
      rutin_tutarlilik_skoru: {
        type: sql.Decimal(10, 2),
      },
    },

    searchable: ["oturum_id", "kullanici_id", "kayit_tarihi"],
  },

  Uyku_Ve_Wellbeing: {
    tableName: "[dbo].[Uyku_Ve_Wellbeing]",
    primaryKey: "olcum_id",

    fields: {
      oturum_id: {
        type: sql.Int,
        required: true,
      },
      uyku_suresi_saat: {
        type: sql.Decimal(10, 2),
      },
      gece_kullanim_saat: {
        type: sql.Decimal(10, 2),
      },
      wellbeing_skoru: {
        type: sql.Decimal(10, 2),
      },
      wellbeing_kategorisi: {
        type: sql.NVarChar(100),
      },
      dijital_bagimlilik_skoru: {
        type: sql.Decimal(10, 2),
      },
      odaklanma_skoru: {
        type: sql.Decimal(10, 2),
      },
    },

    searchable: ["olcum_id", "oturum_id", "wellbeing_kategorisi"],
  },

  Cihaz_Kullanim_Detaylari: {
    tableName: "[dbo].[Cihaz_Kullanim_Detaylari]",
    primaryKey: "kullanim_id",

    fields: {
      oturum_id: {
        type: sql.Int,
        required: true,
      },
      cihaz_id: {
        type: sql.Int,
        required: true,
      },
      kullanim_saati: {
        type: sql.Decimal(10, 2),
      },
      ekran_acma_sayisi: {
        type: sql.Int,
      },
      gunluk_bildirim: {
        type: sql.Int,
      },
    },

    searchable: ["kullanim_id", "oturum_id", "cihaz_id"],
  },
};

/* =========================================
   CRUD HELPER FUNCTIONS
========================================= */

function getCrudConfig(table) {
  if (typeof table !== "string" || !Object.hasOwn(CRUD_TABLES, table)) {
    return null;
  }

  return CRUD_TABLES[table];
}

function validateCrudData(data, config, mode) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return "Geçersiz veri formatı.";
  }

  const allowedFields = Object.keys(config.fields);

  for (const key of Object.keys(data)) {
    if (!Object.hasOwn(config.fields, key)) {
      return `Geçersiz sütun: ${key}`;
    }
  }

  for (const [fieldName, fieldConfig] of Object.entries(config.fields)) {
    if (
      mode === "insert" &&
      fieldConfig.required &&
      (data[fieldName] === undefined ||
        data[fieldName] === null ||
        data[fieldName] === "")
    ) {
      return `${fieldName} alanı zorunludur.`;
    }
  }

  if (Object.keys(data).length === 0) {
    return "İşlem için en az bir alan gereklidir.";
  }

  return null;
}

function normalizeCrudValue(value, fieldConfig, fieldName) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  // Integer
  if (fieldConfig.type === sql.Int) {
    const number = Number(value);

    if (!Number.isInteger(number)) {
      throw new Error(`${fieldName} tam sayı olmalıdır.`);
    }

    return number;
  }

  // Boolean
  if (fieldConfig.type === sql.Bit) {
    if (value === true || value === 1 || value === "1") return true;
    if (value === false || value === 0 || value === "0") return false;

    throw new Error(`${fieldName} geçerli bir boolean değer olmalıdır.`);
  }

  // Decimal
  if (fieldConfig.numeric) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
      throw new Error(`${fieldName} geçerli bir sayı olmalıdır.`);
    }

    return number;
  }

  // Date
  if (fieldConfig.isDate) {
    const date = new Date(`${value}T00:00:00`);

    if (Number.isNaN(date.getTime())) {
      throw new Error(`${fieldName} geçerli bir tarih olmalıdır.`);
    }

    return date;
  }

  // DateTime2
  if (fieldConfig.isDateTime) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      throw new Error(`${fieldName} geçerli bir tarih ve saat olmalıdır.`);
    }

    return date;
  }

  return value;
}

function getCrudError(error) {
  // SQL Server foreign key constraint error
  if (error.number === 547) {
    return {
      status: 409,
      message:
        "Bu kayıt ilişkili başka kayıtlar içeriyor. Önce ilişkili kayıtları kontrol edin.",
    };
  }

  // Duplicate key error
  if (error.number === 2627 || error.number === 2601) {
    return {
      status: 409,
      message: "Bu kayıt zaten mevcut. Tekrarlanan kayıt eklenemez.",
    };
  }

  return {
    status: 500,
    message: "Veritabanı işlemi gerçekleştirilemedi.",
  };
}

/* =========================================
   GET - READ RECORDS
========================================= */

app.get("/api/crud/records", async (req, res) => {
  try {
    const { table, search = "", page = 1, limit = 10 } = req.query;

    const config = getCrudConfig(table);

    if (!config) {
      return res.status(400).json({
        success: false,
        error: "Geçersiz tablo adı.",
      });
    }

    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

    const offset = (currentPage - 1) * pageSize;
    const searchText = String(search).trim().slice(0, 200);

    const pool = await poolPromise;

    let whereClause = "";
    const countRequest = pool.request();
    const dataRequest = pool.request();

    if (searchText) {
      const conditions = config.searchable.map(
        (column) => `CONVERT(NVARCHAR(255), [${column}]) LIKE @search`,
      );

      whereClause = `WHERE (${conditions.join(" OR ")})`;

      countRequest.input("search", sql.NVarChar(200), `%${searchText}%`);

      dataRequest.input("search", sql.NVarChar(200), `%${searchText}%`);
    }

    countRequest.input("offset", sql.Int, offset);
    dataRequest.input("offset", sql.Int, offset);
    dataRequest.input("limit", sql.Int, pageSize);

    const countResult = await countRequest.query(`
      SELECT COUNT_BIG(*) AS total_records
      FROM ${config.tableName}
      ${whereClause};
    `);

    const dataResult = await dataRequest.query(`
      SELECT *
      FROM ${config.tableName}
      ${whereClause}
      ORDER BY [${config.primaryKey}] DESC
      OFFSET @offset ROWS
      FETCH NEXT @limit ROWS ONLY;
    `);

    const totalRecords = Number(countResult.recordset[0].total_records);

    res.json({
      success: true,
      table,
      rows: dataResult.recordset,
      columns: dataResult.recordset.length
        ? Object.keys(dataResult.recordset[0])
        : [],
      record_count: totalRecords,
      total_pages: Math.ceil(totalRecords / pageSize),
      current_page: currentPage,
      page_size: pageSize,
    });
  } catch (error) {
    console.error("CRUD Read Error:", error);

    res.status(500).json({
      success: false,
      error: "Kayıtlar getirilemedi.",
    });
  }
});

/* =========================================
   POST - INSERT RECORD
========================================= */

app.post("/api/crud/records", async (req, res) => {
  try {
    const { table, data } = req.body;

    const config = getCrudConfig(table);

    if (!config) {
      return res.status(400).json({
        success: false,
        error: "Geçersiz tablo adı.",
      });
    }

    const validationError = validateCrudData(data, config, "insert");

    if (validationError) {
      return res.status(400).json({
        success: false,
        error: validationError,
      });
    }

    const entries = Object.entries(data).filter(([field, value]) => {
      const fieldConfig = config.fields[field];

      return !(
        fieldConfig.omitNullOnInsert &&
        (value === null || value === undefined || value === "")
      );
    });

    const pool = await poolPromise;
    const request = pool.request();

    if (entries.length === 0) {
      const result = await request.query(`
        INSERT INTO ${config.tableName}
        OUTPUT INSERTED.[${config.primaryKey}] AS inserted_id
        DEFAULT VALUES;
      `);

      return res.status(201).json({
        success: true,
        message: "Kayıt başarıyla eklendi.",
        inserted_id: result.recordset[0].inserted_id,
      });
    }

    const columns = [];
    const parameters = [];

    entries.forEach(([field, value], index) => {
      const fieldConfig = config.fields[field];
      const parameterName = `param${index}`;

      const normalizedValue = normalizeCrudValue(value, fieldConfig, field);

      request.input(parameterName, fieldConfig.type, normalizedValue);

      columns.push(`[${field}]`);
      parameters.push(`@${parameterName}`);
    });

    const query = `
      INSERT INTO ${config.tableName}
      (${columns.join(", ")})
      OUTPUT INSERTED.[${config.primaryKey}] AS inserted_id
      VALUES (${parameters.join(", ")});
    `;

    const result = await request.query(query);

    res.status(201).json({
      success: true,
      message: "Kayıt başarıyla eklendi.",
      inserted_id: result.recordset[0].inserted_id,
    });
  } catch (error) {
    console.error("CRUD Insert Error:", error);

    const dbError = getCrudError(error);

    res.status(dbError.status).json({
      success: false,
      error: dbError.message,
    });
  }
});

/* =========================================
   PUT - UPDATE RECORD
========================================= */

app.put("/api/crud/records/:id", async (req, res) => {
  try {
    const { table, data } = req.body;
    const recordId = Number(req.params.id);

    const config = getCrudConfig(table);

    if (!config) {
      return res.status(400).json({
        success: false,
        error: "Geçersiz tablo adı.",
      });
    }

    if (!Number.isSafeInteger(recordId) || recordId <= 0) {
      return res.status(400).json({
        success: false,
        error: "Geçersiz kayıt ID'si.",
      });
    }

    const validationError = validateCrudData(data, config, "update");

    if (validationError) {
      return res.status(400).json({
        success: false,
        error: validationError,
      });
    }

    const pool = await poolPromise;
    const request = pool.request();

    request.input("recordId", sql.Int, recordId);

    const setClauses = [];

    Object.entries(data).forEach(([field, value], index) => {
      const fieldConfig = config.fields[field];
      const parameterName = `param${index}`;

      const normalizedValue = normalizeCrudValue(value, fieldConfig, field);

      request.input(parameterName, fieldConfig.type, normalizedValue);

      setClauses.push(`[${field}] = @${parameterName}`);
    });

    const query = `
      UPDATE ${config.tableName}
      SET ${setClauses.join(", ")}
      WHERE [${config.primaryKey}] = @recordId;

      SELECT @@ROWCOUNT AS affected_rows;
    `;

    const result = await request.query(query);
    const affectedRows = result.recordset[0].affected_rows;

    if (affectedRows === 0) {
      return res.status(404).json({
        success: false,
        error: "Güncellenecek kayıt bulunamadı.",
      });
    }

    res.json({
      success: true,
      message: "Kayıt başarıyla güncellendi.",
      affected_rows: affectedRows,
    });
  } catch (error) {
    console.error("CRUD Update Error:", error);

    const dbError = getCrudError(error);

    res.status(dbError.status).json({
      success: false,
      error: dbError.message,
    });
  }
});

/* =========================================
   DELETE - DELETE RECORD
========================================= */

app.delete("/api/crud/records/:id", async (req, res) => {
  try {
    const { table } = req.body;
    const recordId = Number(req.params.id);

    const config = getCrudConfig(table);

    if (!config) {
      return res.status(400).json({
        success: false,
        error: "Geçersiz tablo adı.",
      });
    }

    if (!Number.isSafeInteger(recordId) || recordId <= 0) {
      return res.status(400).json({
        success: false,
        error: "Geçersiz kayıt ID'si.",
      });
    }

    const pool = await poolPromise;

    const result = await pool.request().input("recordId", sql.Int, recordId)
      .query(`
        DELETE FROM ${config.tableName}
        WHERE [${config.primaryKey}] = @recordId;

        SELECT @@ROWCOUNT AS affected_rows;
      `);

    const affectedRows = result.recordset[0].affected_rows;

    if (affectedRows === 0) {
      return res.status(404).json({
        success: false,
        error: "Silinecek kayıt bulunamadı.",
      });
    }

    res.json({
      success: true,
      message: "Kayıt başarıyla silindi.",
      affected_rows: affectedRows,
    });
  } catch (error) {
    console.error("CRUD Delete Error:", error);

    const dbError = getCrudError(error);

    res.status(dbError.status).json({
      success: false,
      error: dbError.message,
    });
  }
});

//  bussiness Rules

/* =========================================
   BUSINESS RULES API
========================================= */

// SQL Server'da tanımlı iş kurallarını kontrol et.
app.get("/api/business-rules", async (req, res) => {
  try {
    const pool = await poolPromise;

    const result = await pool.request().query(`
      SELECT
        'BR01' AS rule_id,
        CASE WHEN EXISTS (
          SELECT 1 FROM sys.check_constraints
          WHERE name = 'CK_Uyku_Suresi'
        ) THEN 'active' ELSE 'inactive' END AS status

      UNION ALL

      SELECT
        'BR02',
        CASE WHEN EXISTS (
          SELECT 1 FROM sys.check_constraints
          WHERE name = 'CK_Gece_Kullanim'
        ) THEN 'active' ELSE 'inactive' END

      UNION ALL

      SELECT
        'BR03',
        CASE WHEN EXISTS (
          SELECT 1 FROM sys.check_constraints
          WHERE name = 'CK_Aktivite_Suresi'
        ) THEN 'active' ELSE 'inactive' END

      UNION ALL

      SELECT
        'BR04',
        CASE WHEN EXISTS (
          SELECT 1 FROM sys.check_constraints
          WHERE name = 'CK_Cihaz_Kullanim_Suresi'
        ) THEN 'active' ELSE 'inactive' END

      UNION ALL

      SELECT
        'BR05',
        CASE WHEN EXISTS (
          SELECT 1
          FROM sys.indexes i
          INNER JOIN sys.tables t
            ON t.object_id = i.object_id
          WHERE t.name = 'Gunluk_Oturumlar'
            AND i.name = 'UQ_Kullanici_Gunluk_Oturum'
            AND i.is_unique = 1
        ) THEN 'active' ELSE 'inactive' END

      UNION ALL

      SELECT
        'BR06',
        CASE WHEN EXISTS (
          SELECT 1
          FROM sys.columns c
          INNER JOIN sys.tables t
            ON t.object_id = c.object_id
          WHERE t.name = 'Kullanicilar'
            AND c.name = 'yas'
            AND c.is_nullable = 0
        ) THEN 'active' ELSE 'inactive' END

      UNION ALL

      SELECT
          'BR07',
          CASE WHEN EXISTS (
              SELECT 1
              FROM sys.foreign_keys
              WHERE name = 'FK__Gunluk_Ot__kulla__5FB337D6'
                AND delete_referential_action = 0
          ) THEN 'active' ELSE 'inactive' END
      UNION ALL

      SELECT
        'BR08',
        CASE WHEN EXISTS (
          SELECT 1
          FROM sys.triggers
          WHERE name = 'TR_Gunluk_Oturumlar_Tarih'
            AND is_disabled = 0
        ) THEN 'active' ELSE 'inactive' END

      UNION ALL

      SELECT
        'BR09',
        CASE WHEN
          EXISTS (
            SELECT 1 FROM sys.check_constraints
            WHERE name = 'CK_Ekran_Acma_Sayisi'
          )
          AND EXISTS (
            SELECT 1 FROM sys.check_constraints
            WHERE name = 'CK_Gunluk_Bildirim'
          )
          THEN 'active' ELSE 'inactive' END

      UNION ALL

      SELECT
        'BR10',
        CASE WHEN
          EXISTS (
            SELECT 1
            FROM sys.default_constraints dc
            INNER JOIN sys.columns c
              ON c.default_object_id = dc.object_id
            INNER JOIN sys.tables t
              ON t.object_id = c.object_id
            WHERE t.name = 'Gunluk_Oturumlar'
              AND c.name = 'hafta_sonu_mu'
          )
          AND EXISTS (
            SELECT 1
            FROM sys.default_constraints dc
            INNER JOIN sys.columns c
              ON c.default_object_id = dc.object_id
            INNER JOIN sys.tables t
              ON t.object_id = c.object_id
            WHERE t.name = 'Gunluk_Oturumlar'
              AND c.name = 'sinav_donemi_mi'
          )
          THEN 'active' ELSE 'inactive' END;
    `);

    const statuses = {};

    result.recordset.forEach((row) => {
      statuses[row.rule_id] = row.status;
    });

    res.json({
      success: true,
      statuses,
    });
  } catch (error) {
    console.error("Business Rules Load Error:", error);

    res.status(500).json({
      success: false,
      error: "İş kuralları yüklenemedi.",
    });
  }
});
app.post("/api/business-rules/test/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const validRules = [
      "BR01",
      "BR02",
      "BR03",
      "BR04",
      "BR05",
      "BR06",
      "BR07",
      "BR08",
      "BR09",
      "BR10",
    ];

    if (!validRules.includes(id)) {
      return res.status(400).json({
        success: false,
        error: "Geçersiz iş kuralı ID'si.",
      });
    }

    return res.json({
      success: true,
      rule_id: id,
      message: `${id} test endpoint bağlantısı başarılı.`,
    });
  } catch (error) {
    console.error("Business Rule Test Error:", error);

    res.status(500).json({
      success: false,
      error: "Test çalıştırılamadı.",
    });
  }
});
const PORT = 3000;
app.listen(PORT, () => {
  console.log(
    `Node.js API sunucusu http://localhost:${PORT} adresinde çalışıyor...`,
  );
});
