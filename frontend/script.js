API_BASE_URL = "http://localhost:3000";

async function loadWellbeingByJobChart() {
  try {
    const response = await fetchWithDashboardFilters(
      `${API_BASE_URL}/api/charts/wellbeing-by-job`,
    );

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }
    console.log("Response:", response);
    const data = await response.json();
    console.log("Data:", data);

    const ctx = document.getElementById("chartStressByJob");

    if (!ctx) return;

    if (window.chartStressByJob instanceof Chart) {
      window.chartStressByJob.destroy();
    }

    window.chartStressByJob = new Chart(ctx, {
      type: "bar",
      data: {
        labels: data.map((item) => item.meslek_adi),
        datasets: [
          {
            label: "Ortalama Wellbeing Skoru",
            data: data.map((item) => Number(item.ort_skor)),
            backgroundColor: "#4fb8ae",
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
          },
        },
        scales: {
          y: {
            beginAtZero: false,
            title: {
              display: true,
              text: "Wellbeing Skoru",
            },
          },
          x: {
            title: {
              display: true,
              text: "Meslekler",
            },
          },
        },
      },
    });
  } catch (error) {
    console.error("Wellbeing by Job Chart Error:", error);
  }
}
async function loadSleepTrendChart() {
  try {
    const response = await fetchWithDashboardFilters(
      `${API_BASE_URL}/api/wellbeing/sleep-trend`,
    );

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error("Invalid API response format");
    }

    renderSleepTrendChart(data);
  } catch (error) {
    console.error("Sleep Trend Chart Error:", error);
  }
}
async function loadActivityShareChart() {
  try {
    const response = await fetchWithDashboardFilters(
      `${API_BASE_URL}/api/charts/activity-share`,
    );

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }

    const result = await response.json();

    const labels = result.labels;
    const values = result.values;
    const durations = result.durations;

    if (!Array.isArray(labels) || !Array.isArray(values)) {
      throw new Error("Invalid chart data format");
    }

    renderActivityShareChart(labels, values, durations);

    console.log("Activity Share Chart Loaded Successfully");
  } catch (error) {
    console.error("Activity Share Chart Error:", error);
  }
}
async function loadScreenAddictionChart() {
  try {
    const response = await fetchWithDashboardFilters(
      `${API_BASE_URL}/api/charts/screen-addiction`,
    );

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }

    const result = await response.json();

    if (!result.points || !Array.isArray(result.points)) {
      throw new Error("Invalid API response format");
    }

    renderScreenAddictionChart(result.points);

    console.log("Screen Addiction Chart Loaded Successfully");
  } catch (error) {
    console.error("Screen Addiction Chart Error:", error);
  }
}

async function loadActivityHeatmap() {
  const container = document.getElementById("activityHeatmap");
  const errorElement = document.getElementById("activityHeatmapError");

  if (!container) return;

  try {
    if (errorElement) errorElement.textContent = "";

    const response = await fetchWithDashboardFilters(
      `${API_BASE_URL}/api/charts/activity-heatmap`,
    );

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }

    const result = await response.json();

    if (
      !Array.isArray(result.days) ||
      !Array.isArray(result.activities) ||
      !Array.isArray(result.records)
    ) {
      throw new Error("Invalid API response format");
    }

    renderActivityHeatmap(result);

    console.log("Activity Heatmap Loaded Successfully");
  } catch (error) {
    console.error("Activity Heatmap Error:", error);

    container.innerHTML = "";

    if (errorElement) {
      errorElement.textContent = "Aktivite yoğunluğu verileri yüklenemedi.";
    }
  }
}

async function loadKpis() {
  try {
    const response = await fetchWithDashboardFilters(
      `${API_BASE_URL}/api/kpis`,
    );

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }

    const kpi = await response.json();

    const setText = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    };

    const hasValue = (v) => v !== null && v !== undefined;

    setText(
      "toplam-kullanici",
      hasValue(kpi.toplam_kullanici)
        ? Number(kpi.toplam_kullanici).toLocaleString("tr-TR")
        : "-",
    );
    setText(
      "ort-uyku",
      hasValue(kpi.ort_uyku) ? `${Number(kpi.ort_uyku)} Saat` : "-",
    );
    setText(
      "ort-wellbeing",
      hasValue(kpi.ort_wellbeing) ? Number(kpi.ort_wellbeing).toFixed(2) : "-",
    );
    setText("baskin-aktivite", kpi.baskin_aktivite || "-");
    setText(
      "yuksek-bagimlilik",
      hasValue(kpi.yuksek_bagimlilik)
        ? Number(kpi.yuksek_bagimlilik).toLocaleString("tr-TR")
        : "-",
    );
  } catch (error) {
    console.error("KPI Error:", error);
  }
}

// Loads (or reloads) every filter-aware dashboard component.
/* ========================================================================
   DASHBOARD LOADING EXPERIENCE

   This section controls the visual feedback shown while dashboard data is
   being requested from the backend. The dashboard makes several requests at
   the same time for KPI values, charts, and activity data. During that period
   we add the `is-loading` class to the dashboard, display a loading indicator,
   and let the CSS show a subtle shimmer effect over the cards and charts.

   The loading state is always removed in the `finally` block, so the page
   returns to its normal appearance whether the requests succeed or fail.
   This improves the user experience by making data refreshes visible instead
   of leaving users wondering whether the dashboard is still working.
   ======================================================================== */
function setDashboardLoading(isLoading) {
  const dashboard = document.getElementById("dashboard");
  if (!dashboard) return;

  dashboard.classList.toggle("is-loading", isLoading);

  let indicator = dashboard.querySelector(".dashboard-loading-indicator");
  if (isLoading && !indicator) {
    indicator = document.createElement("div");
    indicator.className = "dashboard-loading-indicator";
    indicator.setAttribute("role", "status");
    indicator.setAttribute("aria-live", "polite");
    indicator.innerHTML = '<span class="loading-spinner" aria-hidden="true"></span><span>Veriler güncelleniyor...</span>';
    dashboard.prepend(indicator);
  }

  if (indicator) indicator.hidden = !isLoading;
}

async function loadDashboard() {
  setDashboardLoading(true);

  try {
    const dashboardRequests = Promise.allSettled([
      loadKpis(),
      loadWellbeingByJobChart(),
      loadSleepTrendChart(),
      loadActivityShareChart(),
      loadScreenAddictionChart(),
      loadActivityHeatmap(),
    ]);

    // Do not keep the whole dashboard in a loading state because of one
    // delayed request. Cached data should become usable immediately.
    await Promise.race([
      dashboardRequests,
      new Promise((resolve) => setTimeout(resolve, 1200)),
    ]);
  } finally {
    setDashboardLoading(false);
  }
}

// Rendering Functions
function renderSleepTrendChart(data) {
  const ctx = document.getElementById("chartSleepTrend");

  if (!ctx) return;

  const labels = data.map((item) => {
    return new Date(item.tarih).toLocaleDateString("tr-TR");
  });

  const sleepData = data.map((item) => Number(item.ort_uyku));
  const nightUsageData = data.map((item) => Number(item.ort_gece_kullanim));

  if (window.chartSleepTrend instanceof Chart) {
    window.chartSleepTrend.data.labels = labels;
    window.chartSleepTrend.data.datasets[0].data = sleepData;
    window.chartSleepTrend.data.datasets[1].data = nightUsageData;

    window.chartSleepTrend.update("none");
    return;
  }

  window.chartSleepTrend = new Chart(ctx, {
    type: "line",

    data: {
      labels: labels,
      datasets: [
        {
          label: "Ortalama Uyku Süresi (Saat)",
          data: sleepData,
          borderColor: "#4fb8ae",
          backgroundColor: "rgba(79, 184, 174, 0.15)",
          tension: 0.3,
          fill: true,
          yAxisID: "y",
        },
        {
          label: "Gece Kullanım Süresi (Saat)",
          data: nightUsageData,
          borderColor: "#8b7fd9",
          backgroundColor: "rgba(139, 127, 217, 0.15)",
          tension: 0.3,
          fill: true,
          yAxisID: "y1",
        },
      ],
    },

    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "index",
        intersect: false,
      },
      plugins: {
        legend: {
          display: true,
          position: "top",
        },
        tooltip: {
          enabled: true,
        },
      },
      scales: {
        x: {
          title: {
            display: true,
            text: "Tarih",
          },
        },

        y: {
          type: "linear",
          position: "left",
          title: {
            display: true,
            text: "Uyku Süresi (Saat)",
          },
        },

        y1: {
          type: "linear",
          position: "right",
          grid: {
            drawOnChartArea: false,
          },
          title: {
            display: true,
            text: "Gece Kullanım Süresi (Saat)",
          },
        },
      },
    },
  });
}
function renderActivityShareChart(labels, values, durations) {
  const ctx = document.getElementById("chartActivityShare");

  if (!ctx) return;

  const colors = [
    "#4fb8ae",
    "#8b7fd9",
    "#ed9070",
    "#5b9bd5",
    "#e6b85c",
    "#7db58a",
    "#d77fa5",
    "#8c9ba5",
  ];

  if (window.chartActivityShare instanceof Chart) {
    window.chartActivityShare.data.labels = labels;
    window.chartActivityShare.data.datasets[0].data = values;
    window.chartActivityShare.update();
  } else {
    window.chartActivityShare = new Chart(ctx, {
      type: "doughnut",

      data: {
        labels: labels,

        datasets: [
          {
            data: values,

            backgroundColor: labels.map(
              (_, index) => colors[index % colors.length],
            ),

            borderWidth: 2,
            borderColor: "#ffffff",
            hoverOffset: 8,
          },
        ],
      },

      options: {
        responsive: true,
        maintainAspectRatio: false,

        cutout: "65%",

        plugins: {
          legend: {
            position: "bottom",

            labels: {
              padding: 18,
              usePointStyle: true,
            },
          },

          tooltip: {
            callbacks: {
              label: function (context) {
                const index = context.dataIndex;

                return [
                  `${context.label}: ${context.parsed.toFixed(2)}%`,
                  `Toplam Süre: ${Number(durations[index]).toLocaleString("tr-TR")} dakika`,
                ];
              },
            },
          },
        },
      },
    });
  }

  // Update summary
  updateActivityShareSummary(labels, values, durations);
}

function updateActivityShareSummary(labels, values, durations) {
  const summary = document.getElementById("activityShareSummary");

  if (!summary) return;

  const totalDuration = durations.reduce(
    (sum, value) => sum + Number(value),
    0,
  );

  if (values.length === 0) {
    summary.innerHTML = `
        <div class="activity-summary-item">
            <strong>Veri bulunamadı</strong>
            <span>Seçilen filtrelere uygun kayıt yok.</span>
        </div>
    `;
    return;
  }

  const highestIndex = values.indexOf(Math.max(...values));

  summary.innerHTML = `
        <div class="activity-summary-item">
            <strong>Toplam Aktivite Süresi</strong>
            <span>
                ${totalDuration.toLocaleString("tr-TR", {
                  maximumFractionDigits: 2,
                })} dakika
            </span>
        </div>

        <div class="activity-summary-item">
            <strong>En Fazla Zaman Ayrılan Aktivite</strong>
            <span>
                ${labels[highestIndex]} (${Number(values[highestIndex]).toFixed(2)}%)
            </span>
        </div>
    `;
}
function renderScreenAddictionChart(points) {
  const ctx = document.getElementById("chartScreenStress");

  if (!ctx) return;

  const chartData = points.map((point) => ({
    x: Number(point.x),
    y: Number(point.y),
    count: Number(point.count),
  }));

  if (window.chartScreenStress instanceof Chart) {
    window.chartScreenStress.data.datasets[0].data = chartData;
    window.chartScreenStress.update("none");
    return;
  }

  window.chartScreenStress = new Chart(ctx, {
    type: "scatter",

    data: {
      datasets: [
        {
          label: "Ortalama Dijital Bağımlılık Skoru",
          data: chartData,

          backgroundColor: "#4fb8ae",
          borderColor: "#4fb8ae",
          pointRadius: 7,
          pointHoverRadius: 10,
        },
      ],
    },

    options: {
      responsive: true,
      maintainAspectRatio: false,

      plugins: {
        legend: {
          display: true,
          position: "top",
        },

        tooltip: {
          callbacks: {
            label: function (context) {
              const point = context.raw;

              return [
                `Ekran Süresi: ${point.x} saat`,
                `Bağımlılık Skoru: ${point.y}`,
                `Oturum Sayısı: ${point.count}`,
              ];
            },
          },
        },
      },

      scales: {
        x: {
          type: "linear",
          position: "bottom",

          title: {
            display: true,
            text: "Ekran Süresi (Saat)",
          },

          ticks: {
            precision: 1,
          },
        },

        y: {
          type: "linear",

          title: {
            display: true,
            text: "Dijital Bağımlılık Skoru",
          },

          beginAtZero: true,
        },
      },
    },
  });
}
function renderActivityHeatmap(data) {
  const container = document.getElementById("activityHeatmap");

  if (!container) return;

  const { days, activities, records } = data;

  if (days.length === 0 || activities.length === 0) {
    container.innerHTML = "<p>Gösterilecek veri bulunamadı.</p>";
    return;
  }

  // Convert records into a lookup structure.
  const activityMap = new Map();

  records.forEach((record) => {
    const key = `${record.activity}_${record.day}`;
    activityMap.set(key, Number(record.minutes) || 0);
  });

  // Find maximum duration for color intensity.
  const maxMinutes = Math.max(
    0,
    ...records.map((record) => Number(record.minutes) || 0),
  );

  // Build the heatmap.
  let html = `
    <div class="heatmap-grid">
      <div class="heatmap-header"></div>
  `;

  days.forEach((day) => {
    html += `<div class="heatmap-header">${day}</div>`;
  });

  activities.forEach((activity) => {
    html += `<div class="heatmap-row-label">${activity}</div>`;

    days.forEach((day, dayIndex) => {
      const key = `${activity}_${dayIndex}`;
      const minutes = activityMap.get(key) || 0;

      const intensity = maxMinutes > 0 ? minutes / maxMinutes : 0;

      const color =
        minutes === 0
          ? "#f1f1f1"
          : `rgba(79, 184, 174, ${0.2 + intensity * 0.8})`;

      const hours = (minutes / 60).toFixed(1);

      html += `
        <div
          class="heatmap-cell"
          style="background-color: ${color}"
          title="${activity} | ${day}: ${minutes} dakika (${hours} saat)"
          aria-label="${activity}, ${day}: ${minutes} dakika"
        >
          ${minutes > 0 ? minutes : "-"}
        </div>
      `;
    });
  });

  html += "</div>";

  container.innerHTML = html;
}

// ==========================================
// DYNAMIC DASHBOARD FILTERING
// ==========================================

let dashboardFilters = {
  startDate: "",
  endDate: "",
  ageGroup: "",
  gender: "",
  job: "",
};

// 1. Load gender and job options from backend
async function loadDashboardFilterOptions() {
  const genderSelect = document.getElementById("gender");
  const jobSelect = document.getElementById("job");
  const statusElement = document.getElementById("filterStatus");

  try {
    const response = await fetch(
      `${API_BASE_URL}/api/dashboard/filter-options`,
    );

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }

    const result = await response.json();

    // Populate gender options
    if (genderSelect) {
      genderSelect.innerHTML = '<option value="">Tüm Cinsiyetler</option>';

      result.genders.forEach((gender) => {
        const option = document.createElement("option");
        option.value = gender;
        option.textContent = gender;
        genderSelect.appendChild(option);
      });
    }

    // Populate job options
    if (jobSelect) {
      jobSelect.innerHTML = '<option value="">Tüm Meslekler</option>';

      result.jobs.forEach((job) => {
        const option = document.createElement("option");
        option.value = job.id;
        option.textContent = job.name;
        jobSelect.appendChild(option);
      });
    }
  } catch (error) {
    console.error("Filter options error:", error);

    if (statusElement) {
      statusElement.textContent = "Filtre seçenekleri yüklenemedi.";
    }
  }
}

// 2. Read current filter values
function getDashboardFilterValues() {
  return {
    startDate: document.getElementById("startDate")?.value || "",
    endDate: document.getElementById("endDate")?.value || "",
    ageGroup: document.getElementById("ageGroup")?.value || "",
    gender: document.getElementById("gender")?.value || "",
    job: document.getElementById("job")?.value || "",
  };
}

// 3. Validate date range
function validateDashboardFilters(filters) {
  if (
    filters.startDate &&
    filters.endDate &&
    filters.startDate > filters.endDate
  ) {
    return "Başlangıç tarihi bitiş tarihinden sonra olamaz.";
  }

  return null;
}

// 4. Apply filters
function applyDashboardFilters() {
  const filters = getDashboardFilterValues();
  const statusElement = document.getElementById("filterStatus");

  const validationError = validateDashboardFilters(filters);

  if (validationError) {
    if (statusElement) {
      statusElement.textContent = validationError;
    }
    return;
  }

  dashboardFilters = filters;

  // Make the selected filters accessible to dashboard functions.
  window.dashboardFilters = dashboardFilters;

  if (statusElement) {
    statusElement.textContent = "Filtreler uygulandı.";
  }

  // Notify dashboard components that filters have changed.
  window.dispatchEvent(
    new CustomEvent("dashboardFiltersChanged", {
      detail: { ...dashboardFilters },
    }),
  );

  console.log("Applied Dashboard Filters:", dashboardFilters);
}

// 5. Reset filters
function resetDashboardFilters() {
  const filterIds = ["startDate", "endDate", "ageGroup", "gender", "job"];

  filterIds.forEach((id) => {
    const element = document.getElementById(id);

    if (element) {
      element.value = "";
    }
  });

  dashboardFilters = {
    startDate: "",
    endDate: "",
    ageGroup: "",
    gender: "",
    job: "",
  };

  window.dashboardFilters = dashboardFilters;

  const statusElement = document.getElementById("filterStatus");

  if (statusElement) {
    statusElement.textContent = "Tüm filtreler temizlendi.";
  }

  window.dispatchEvent(
    new CustomEvent("dashboardFiltersChanged", {
      detail: { ...dashboardFilters },
    }),
  );

  console.log("Dashboard Filters Reset");
}

// 6. Build URL with filter parameters
function buildDashboardFilterUrl(url) {
  const filters = window.dashboardFilters || {};
  const separator = url.includes("?") ? "&" : "?";

  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) {
      params.append(key, value);
    }
  });

  const queryString = params.toString();

  return queryString ? `${url}${separator}${queryString}` : url;
}

// 7. Fetch helper for filtered dashboard endpoints
async function fetchWithDashboardFilters(url, options = {}) {
  const filteredUrl = buildDashboardFilterUrl(url);

  return fetch(filteredUrl, options);
}

// 8. Connect buttons
document
  .getElementById("applyFilters")
  ?.addEventListener("click", applyDashboardFilters);

document
  .getElementById("resetFilters")
  ?.addEventListener("click", resetDashboardFilters);

// 9. Initialize filter options
loadDashboardFilterOptions();

// Initialize global filters
window.dashboardFilters = dashboardFilters;

// Reload all charts and KPIs whenever filters are applied or reset.
window.addEventListener("dashboardFiltersChanged", loadDashboard);

// DOMContentLoaded fires after all parser-blocking scripts (including the
// Chart.js CDN tag that comes after this file) have executed.
document.addEventListener("DOMContentLoaded", loadDashboard);

// Sidebar toggle functionality
document.addEventListener("DOMContentLoaded", () => {
  const navItems = document.querySelectorAll(".nav-item");
  const sections = document.querySelectorAll(".page-section");

  navItems.forEach((item) => {
    item.addEventListener("click", () => {
      // Get target section ID
      const targetId = item.dataset.target;

      // Update active navigation item
      navItems.forEach((nav) => nav.classList.remove("active"));
      item.classList.add("active");

      // Hide all sections
      sections.forEach((section) => {
        section.classList.remove("active");
      });

      // Show selected section
      const targetSection = document.getElementById(targetId);

      if (targetSection) {
        targetSection.classList.add("active");
      }
    });
  });
});

///////// SQL PANELİ İÇİN EKLENEN KODLAR //////////
// 1. Fixed SQL query catalog

const SQL_QUERIES = [
  // 1. CREATE
  {
    id: "create_analysis_table",
    title: "Analiz Tablosu Oluşturma",
    description: "Dijital kullanım analizleri için yeni bir tablo oluşturur.",
    sql: `CREATE TABLE Dijital_Kullanim_Analizi (
    analiz_id INT IDENTITY(1,1) PRIMARY KEY,
    kullanici_id INT NOT NULL,
    toplam_kullanim_saati DECIMAL(8,2),
    analiz_tarihi DATE DEFAULT GETDATE()
);`,
  },
  {
    id: "create_temp_table",
    title: "Geçici Analiz Tablosu",
    description:
      "Kullanıcıların toplam cihaz kullanım sürelerini geçici tabloda saklar.",
    sql: `CREATE TABLE #Yuksek_Kullanim (
    kullanici_id INT,
    toplam_saat DECIMAL(8,2),
    bildirim_sayisi INT
);

INSERT INTO #Yuksek_Kullanim
SELECT
    g.kullanici_id,
    SUM(c.kullanim_saati),
    SUM(c.gunluk_bildirim)
FROM Gunluk_Oturumlar g
JOIN Cihaz_Kullanim_Detaylari c
    ON g.oturum_id = c.oturum_id
GROUP BY g.kullanici_id;

SELECT * FROM #Yuksek_Kullanim;
DROP TABLE #Yuksek_Kullanim;`,
  },

  // 2. SELECT
  {
    id: "user_profiles",
    title: "Kullanıcı Profilleri",
    description: "Kullanıcıların temel profil bilgilerini listeler.",
    sql: `SELECT
    kullanici_id,
    yas,
    cinsiyet,
    calisma_duzeni,
    uzaktan_calisma
FROM Kullanicilar;`,
  },
  {
    id: "sleep_wellbeing",
    title: "Uyku ve İyi Oluş Verileri",
    description:
      "Kullanıcıların uyku, wellbeing ve odaklanma verilerini listeler.",
    sql: `SELECT
    oturum_id,
    uyku_suresi_saat,
    gece_kullanim_saat,
    wellbeing_skoru,
    odaklanma_skoru
FROM Uyku_Ve_Wellbeing
ORDER BY wellbeing_skoru DESC;`,
  },

  // 3. WHERE
  {
    id: "remote_workers",
    title: "Uzaktan Çalışan Kullanıcılar",
    description: "Uzaktan çalışan kullanıcıları filtreler.",
    sql: `SELECT *
FROM Kullanicilar
WHERE uzaktan_calisma = 1;`,
  },
  {
    id: "low_sleep_sessions",
    title: "Düşük Uyku Süreli Oturumlar",
    description: "6 saatten az uyku süresine sahip oturumları getirir.",
    sql: `SELECT
    oturum_id,
    uyku_suresi_saat,
    wellbeing_skoru
FROM Uyku_Ve_Wellbeing
WHERE uyku_suresi_saat < 6;`,
  },

  // 4. LIKE
  {
    id: "jobs_search",
    title: "Meslek İsmi Arama",
    description: "İsminde belirli bir karakter bulunan meslekleri arar.",
    sql: `SELECT *
FROM Meslekler
WHERE meslek_adi LIKE N'%m%';`,
  },
  {
    id: "wellbeing_category_search",
    title: "İyi Oluş Kategorisi Arama",
    description: "Belirli bir kelimeyi içeren iyi oluş kategorilerini bulur.",
    sql: `SELECT DISTINCT wellbeing_kategorisi
FROM Uyku_Ve_Wellbeing
WHERE wellbeing_kategorisi LIKE N'%yüksek%';`,
  },

  // 5. AGGREGATE FUNCTIONS
  {
    id: "user_age_statistics",
    title: "Kullanıcı Yaş İstatistikleri",
    description:
      "Kullanıcıların yaş ortalamasını, minimum ve maksimum yaşını hesaplar.",
    sql: `SELECT
    COUNT(*) AS toplam_kullanici,
    AVG(CAST(yas AS DECIMAL(10,2))) AS ortalama_yas,
    MIN(yas) AS minimum_yas,
    MAX(yas) AS maksimum_yas
FROM Kullanicilar;`,
  },
  {
    id: "device_usage_statistics",
    title: "Cihaz Kullanım İstatistikleri",
    description:
      "Toplam ve ortalama cihaz kullanımını, ekran açma ve bildirim sayılarını hesaplar.",
    sql: `SELECT
    SUM(kullanim_saati) AS toplam_kullanim_saati,
    AVG(kullanim_saati) AS ortalama_kullanim,
    MAX(kullanim_saati) AS maksimum_kullanim,
    SUM(ekran_acma_sayisi) AS toplam_ekran_acma,
    SUM(gunluk_bildirim) AS toplam_bildirim
FROM Cihaz_Kullanim_Detaylari;`,
  },

  // 6. CASE / ORDER BY / DISTINCT
  {
    id: "age_groups",
    title: "Yaş Gruplarına Göre Sınıflandırma",
    description: "CASE kullanarak kullanıcıları yaş gruplarına ayırır.",
    sql: `SELECT
    kullanici_id,
    yas,
    CASE
        WHEN yas < 18 THEN N'18 yaş altı'
        WHEN yas BETWEEN 18 AND 24 THEN N'18-24'
        WHEN yas BETWEEN 25 AND 34 THEN N'25-34'
        WHEN yas BETWEEN 35 AND 44 THEN N'35-44'
        ELSE N'45 ve üzeri'
    END AS yas_grubu
FROM Kullanicilar;`,
  },
  {
    id: "sleep_ranking",
    title: "Uyku Süresine Göre Sıralama",
    description:
      "Uyku sürelerini ve wellbeing skorlarını azalan sırada listeler.",
    sql: `SELECT
    oturum_id,
    uyku_suresi_saat,
    wellbeing_skoru
FROM Uyku_Ve_Wellbeing
ORDER BY
    uyku_suresi_saat DESC,
    wellbeing_skoru DESC;`,
  },
  {
    id: "distinct_devices",
    title: "Benzersiz Cihaz Türleri",
    description: "Veritabanındaki farklı cihaz türlerini listeler.",
    sql: `SELECT DISTINCT cihaz_adi
FROM Cihaz_Turleri
ORDER BY cihaz_adi;`,
  },

  // 7. GROUP BY
  {
    id: "users_by_gender",
    title: "Cinsiyete Göre Kullanıcı Dağılımı",
    description:
      "Cinsiyet gruplarına göre kullanıcı sayılarını ve yaş ortalamalarını hesaplar.",
    sql: `SELECT
    cinsiyet,
    COUNT(*) AS kullanici_sayisi,
    AVG(CAST(yas AS DECIMAL(10,2))) AS ortalama_yas
FROM Kullanicilar
GROUP BY cinsiyet;`,
  },
  {
    id: "usage_by_device",
    title: "Cihaz Türlerine Göre Kullanım",
    description:
      "Cihaz türlerine göre toplam ve ortalama kullanım sürelerini hesaplar.",
    sql: `SELECT
    ct.cihaz_adi,
    COUNT(*) AS kullanim_kaydi,
    SUM(ck.kullanim_saati) AS toplam_kullanim_saati,
    AVG(ck.kullanim_saati) AS ortalama_kullanim
FROM Cihaz_Kullanim_Detaylari ck
INNER JOIN Cihaz_Turleri ct
    ON ck.cihaz_id = ct.cihaz_id
GROUP BY ct.cihaz_adi
ORDER BY toplam_kullanim_saati DESC;`,
  },

  // 8. HAVING
  {
    id: "high_usage_devices",
    title: "Yüksek Kullanımlı Cihazlar",
    description:
      "Ortalama kullanım süresi 3 saatten fazla olan cihazları bulur.",
    sql: `SELECT
    cihaz_id,
    AVG(kullanim_saati) AS ortalama_kullanim
FROM Cihaz_Kullanim_Detaylari
GROUP BY cihaz_id
HAVING AVG(kullanim_saati) > 3;`,
  },
  {
    id: "jobs_with_many_users",
    title: "Kullanıcı Sayısı Yüksek Meslekler",
    description: "En az 5 kullanıcısı bulunan meslekleri listeler.",
    sql: `SELECT
    m.meslek_adi,
    COUNT(k.kullanici_id) AS kullanici_sayisi
FROM Meslekler m
INNER JOIN Kullanicilar k
    ON m.meslek_id = k.meslek_id
GROUP BY m.meslek_adi
HAVING COUNT(k.kullanici_id) >= 5;`,
  },

  // 9. JOIN
  {
    id: "user_job_education",
    title: "Kullanıcı Meslek ve Eğitim Bilgileri",
    description: "Kullanıcı, meslek ve eğitim tablolarını birleştirir.",
    sql: `SELECT
    k.kullanici_id,
    k.yas,
    k.cinsiyet,
    m.meslek_adi,
    e.seviye_adi
FROM Kullanicilar k
INNER JOIN Meslekler m
    ON k.meslek_id = m.meslek_id
INNER JOIN Egitim_Seviyeleri e
    ON k.egitim_id = e.egitim_id;`,
  },
  {
    id: "user_sleep_sessions",
    title: "Kullanıcı Uyku ve Oturum Bilgileri",
    description:
      "Kullanıcıların oturum, uyku ve wellbeing bilgilerini birleştirir.",
    sql: `SELECT
    k.kullanici_id,
    g.kayit_tarihi,
    u.uyku_suresi_saat,
    u.gece_kullanim_saat,
    u.wellbeing_skoru
FROM Kullanicilar k
INNER JOIN Gunluk_Oturumlar g
    ON k.kullanici_id = g.kullanici_id
INNER JOIN Uyku_Ve_Wellbeing u
    ON g.oturum_id = u.oturum_id;`,
  },
  {
    id: "user_devices",
    title: "Kullanıcı ve Cihaz İlişkileri",
    description: "Kullanıcıların hangi cihazları kullandığını listeler.",
    sql: `SELECT
    k.kullanici_id,
    ct.cihaz_adi,
    kc.birincil_cihaz_mi
FROM Kullanicilar k
INNER JOIN Kullanici_Cihazlari kc
    ON k.kullanici_id = kc.kullanici_id
INNER JOIN Cihaz_Turleri ct
    ON kc.cihaz_id = ct.cihaz_id;`,
  },
  {
    id: "session_activities",
    title: "Oturum Aktivite Analizi",
    description: "Oturum aktivitelerini kategorileriyle birlikte listeler.",
    sql: `SELECT
    g.oturum_id,
    g.kullanici_id,
    ak.kategori_adi,
    oa.sure_dakika
FROM Gunluk_Oturumlar g
INNER JOIN Oturum_Aktiviteleri oa
    ON g.oturum_id = oa.oturum_id
INNER JOIN Aktivite_Kategorileri ak
    ON oa.kategori_id = ak.kategori_id;`,
  },

  // 10. SUBQUERIES
  {
    id: "above_average_dependency",
    title: "Ortalamanın Üzerinde Dijital Bağımlılık",
    description:
      "Ortalama dijital bağımlılık skorunun üzerindeki oturumları bulur.",
    sql: `SELECT
    oturum_id,
    dijital_bagimlilik_skoru,
    wellbeing_skoru
FROM Uyku_Ve_Wellbeing
WHERE dijital_bagimlilik_skoru > (
    SELECT AVG(dijital_bagimlilik_skoru)
    FROM Uyku_Ve_Wellbeing
);`,
  },
  {
    id: "most_devices_users",
    title: "En Fazla Cihaza Sahip Kullanıcılar",
    description: "En fazla cihaz kaydı bulunan kullanıcıları bulur.",
    sql: `SELECT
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
);`,
  },

  // 11. VIEW
  {
    id: "create_user_behavior_view",
    title: "Dijital Davranış Görünümü Oluşturma",
    description:
      "Kullanıcıların dijital davranış, uyku ve wellbeing verilerini bir görünümde birleştirir.",
    sql: `CREATE OR ALTER VIEW vw_Kullanici_Dijital_Davranis AS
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
    ON g.oturum_id = u.oturum_id;`,
  },
  {
    id: "analyze_user_behavior_view",
    title: "Dijital Davranış Görünümünü Analiz Etme",
    description:
      "Oluşturulan VIEW üzerinden mesleklere göre wellbeing analizi yapar.",
    sql: `SELECT
    meslek_adi,
    COUNT(*) AS toplam_oturum,
    AVG(uyku_suresi_saat) AS ortalama_uyku,
    AVG(gece_kullanim_saat) AS ortalama_gece_kullanimi,
    AVG(wellbeing_skoru) AS ortalama_wellbeing
FROM vw_Kullanici_Dijital_Davranis
GROUP BY meslek_adi
ORDER BY ortalama_wellbeing DESC;`,
  },

  // 12. ADVANCED SQL
  {
    id: "weekend_comparison",
    title: "Hafta İçi ve Hafta Sonu Karşılaştırması",
    description:
      "Hafta sonu ve hafta içi oturum sayılarını ve rutin tutarlılığını karşılaştırır.",
    sql: `SELECT
    hafta_sonu_mu,
    COUNT(*) AS toplam_oturum,
    AVG(rutin_tutarlilik_skoru) AS ortalama_rutin
FROM Gunluk_Oturumlar
GROUP BY hafta_sonu_mu;`,
  },
  {
    id: "activity_duration",
    title: "Aktivite Kategorilerine Göre Süre",
    description:
      "Aktivite kategorilerinin toplam ve ortalama sürelerini hesaplar.",
    sql: `SELECT
    ak.kategori_adi,
    COUNT(oa.aktivite_kayit_id) AS aktivite_sayisi,
    SUM(oa.sure_dakika) AS toplam_sure,
    AVG(oa.sure_dakika) AS ortalama_sure
FROM Aktivite_Kategorileri ak
INNER JOIN Oturum_Aktiviteleri oa
    ON ak.kategori_id = oa.kategori_id
GROUP BY ak.kategori_adi
ORDER BY toplam_sure DESC;`,
  },
  {
    id: "users_without_sessions",
    title: "Hiç Oturumu Olmayan Kullanıcılar",
    description:
      "LEFT JOIN kullanarak henüz oturum kaydı bulunmayan kullanıcıları bulur.",
    sql: `SELECT
    k.kullanici_id,
    k.yas,
    k.cinsiyet
FROM Kullanicilar k
LEFT JOIN Gunluk_Oturumlar g
    ON k.kullanici_id = g.kullanici_id
WHERE g.oturum_id IS NULL;`,
  },
  {
    id: "low_sleep_users",
    title: "Düşük Uyku Süreli Kullanıcılar",
    description:
      "EXISTS kullanarak en az bir düşük uyku süreli oturumu bulunan kullanıcıları bulur.",
    sql: `SELECT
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
);`,
  },
  {
    id: "exam_focus_analysis",
    title: "Sınav Dönemi Odaklanma Analizi",
    description:
      "Sınav dönemindeki kullanıcıların mesleklere göre odaklanma ve uyku ortalamalarını karşılaştırır.",
    sql: `SELECT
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
ORDER BY ortalama_odaklanma DESC;`,
  },
];

let selectedQuery = null;

// 2. DOM Elements
const queryList = document.getElementById("query-list");
const queryTitle = document.getElementById("selected-query-title");
const sqlCode = document.querySelector("#sql-code code");
const recordCount = document.getElementById("record-count");
const queryStatus = document.getElementById("query-status");
const resultTable = document.getElementById("query-result-table");

// 3. Render query list
function renderQueryList() {
  queryList.replaceChildren();

  SQL_QUERIES.forEach((query) => {
    const button = document.createElement("button");

    button.className = "query-item";
    button.textContent = query.title;
    button.type = "button";

    button.addEventListener("click", () => {
      document
        .querySelectorAll(".query-item")
        .forEach((item) => item.classList.remove("active"));

      button.classList.add("active");

      selectQuery(query);
    });

    queryList.appendChild(button);
  });
}

// 4. Select a query
function selectQuery(query) {
  selectedQuery = query;

  queryTitle.textContent = query.title;
  sqlCode.textContent = query.sql;

  queryStatus.textContent = "Seçildi";
  recordCount.textContent = "-";

  // Highlight selected query
  document.querySelectorAll(".query-item").forEach((button) => {
    button.classList.toggle("active", button.textContent === query.title);
  });

  // Reset previous results
  resultTable.querySelector("thead").replaceChildren();

  const tbody = resultTable.querySelector("tbody");
  tbody.replaceChildren();

  const row = tbody.insertRow();
  const cell = row.insertCell();
  cell.textContent = "Sorguyu çalıştırmak için butona basın.";
}

// 5. Execute query
async function executeQuery() {
  if (!selectedQuery) {
    alert("Lütfen önce bir sorgu seçin.");
    return;
  }

  queryStatus.textContent = "Çalıştırılıyor...";

  try {
    const response = await fetch(`${API_BASE_URL}/api/sql/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query_id: selectedQuery.id,
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }

    const result = await response.json();

    renderResults(result);

    queryStatus.textContent = "Başarılı";
  } catch (error) {
    console.error("SQL execution error:", error);

    queryStatus.textContent = "Hata";

    const tbody = resultTable.querySelector("tbody");
    tbody.replaceChildren();

    const row = tbody.insertRow();
    row.insertCell().textContent = error.message;
  }
}

// 6. Render backend results
function renderResults(result) {
  const { columns, rows } = result;

  recordCount.textContent = rows.length;

  const thead = resultTable.querySelector("thead");
  const tbody = resultTable.querySelector("tbody");

  thead.replaceChildren();
  tbody.replaceChildren();

  // Table headers
  const headerRow = thead.insertRow();

  columns.forEach((column) => {
    const th = document.createElement("th");
    th.textContent = column;
    headerRow.appendChild(th);
  });

  // Table data
  rows.forEach((rowData) => {
    const row = tbody.insertRow();

    columns.forEach((column) => {
      const cell = row.insertCell();
      cell.textContent = rowData[column] ?? "-";
    });
  });

  if (rows.length === 0) {
    const row = tbody.insertRow();
    const cell = row.insertCell();

    cell.colSpan = columns.length || 1;
    cell.textContent = "Sonuç bulunamadı.";
  }
}

// 7. Initialize
renderQueryList();

// Expose execution function to the HTML button
document
  .getElementById("execute-query-btn")
  .addEventListener("click", executeQuery);

//////// CRUD PANELİ İÇİN EKLENEN KODLAR ////////

/* =========================================
   CRUD MANAGEMENT SYSTEM
========================================= */

const CRUD_API = "http://localhost:3000/api/crud/records";

const CRUD_CONFIG = {
  Kullanicilar: {
    title: "Kullanıcılar",
    primaryKey: "kullanici_id",
    fields: [
      { name: "yas", label: "Yaş", type: "number", required: true },
      { name: "cinsiyet", label: "Cinsiyet", type: "text", required: true },
      { name: "meslek_id", label: "Meslek ID", type: "number", required: true },
      { name: "egitim_id", label: "Eğitim ID", type: "number", required: true },
      { name: "calisma_duzeni", label: "Çalışma Düzeni", type: "text" },
      { name: "uzaktan_calisma", label: "Uzaktan Çalışma", type: "checkbox" },
      {
        name: "olusturma_tarihi",
        label: "Oluşturma Tarihi",
        type: "datetime-local",
      },
    ],
  },

  Gunluk_Oturumlar: {
    title: "Günlük Oturumlar",
    primaryKey: "oturum_id",
    fields: [
      {
        name: "kullanici_id",
        label: "Kullanıcı ID",
        type: "number",
        required: true,
      },
      {
        name: "kayit_tarihi",
        label: "Kayıt Tarihi",
        type: "date",
        required: true,
      },
      { name: "hafta_sonu_mu", label: "Hafta Sonu mu?", type: "checkbox" },
      { name: "sinav_donemi_mi", label: "Sınav Dönemi mi?", type: "checkbox" },
      {
        name: "rutin_tutarlilik_skoru",
        label: "Rutin Tutarlılık Skoru",
        type: "number",
        step: "0.01",
      },
    ],
  },

  Uyku_Ve_Wellbeing: {
    title: "Uyku ve Wellbeing",
    primaryKey: "olcum_id",
    fields: [
      { name: "oturum_id", label: "Oturum ID", type: "number", required: true },
      {
        name: "uyku_suresi_saat",
        label: "Uyku Süresi (Saat)",
        type: "number",
        step: "0.1",
      },
      {
        name: "gece_kullanim_saat",
        label: "Gece Kullanım (Saat)",
        type: "number",
        step: "0.1",
      },
      {
        name: "wellbeing_skoru",
        label: "Wellbeing Skoru",
        type: "number",
        step: "0.01",
      },
      {
        name: "wellbeing_kategorisi",
        label: "Wellbeing Kategorisi",
        type: "text",
      },
      {
        name: "dijital_bagimlilik_skoru",
        label: "Dijital Bağımlılık Skoru",
        type: "number",
        step: "0.01",
      },
      {
        name: "odaklanma_skoru",
        label: "Odaklanma Skoru",
        type: "number",
        step: "0.01",
      },
    ],
  },

  Cihaz_Kullanim_Detaylari: {
    title: "Cihaz Kullanım Detayları",
    primaryKey: "kullanim_id",
    fields: [
      { name: "oturum_id", label: "Oturum ID", type: "number", required: true },
      { name: "cihaz_id", label: "Cihaz ID", type: "number", required: true },
      {
        name: "kullanim_saati",
        label: "Kullanım Saati",
        type: "number",
        step: "0.01",
      },
      { name: "ekran_acma_sayisi", label: "Ekran Açma Sayısı", type: "number" },
      { name: "gunluk_bildirim", label: "Günlük Bildirim", type: "number" },
    ],
  },
};

/* =========================================
   DOM ELEMENTS
========================================= */

const crudSearch = document.getElementById("crud-search");
const crudTableSelect = document.getElementById("crud-table-select");
const crudSearchBtn = document.getElementById("crud-search-btn");
const crudTable = document.getElementById("crud-records-table");
const crudTableHead = crudTable.querySelector("thead");
const crudTableBody = crudTable.querySelector("tbody");
const crudRecordCount = document.getElementById("crud-record-count");
const crudPagination = document.getElementById("crud-pagination");
const crudToast = document.getElementById("crud-toast");

let currentPage = 1;
const pageSize = 10;
let currentRecords = [];
let currentModalMode = null;

/* =========================================
   API HELPER
========================================= */

async function crudRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || data.success === false) {
    throw new Error(data.error || "İşlem gerçekleştirilemedi.");
  }

  return data;
}

/* =========================================
   TOAST NOTIFICATION
========================================= */

function showCrudToast(message, type = "success") {
  crudToast.textContent = message;
  crudToast.className = `show ${type}`;

  clearTimeout(showCrudToast.timeout);

  showCrudToast.timeout = setTimeout(() => {
    crudToast.className = "";
  }, 3000);
}

/* =========================================
   GET SELECTED TABLE
========================================= */

function getSelectedTable() {
  return crudTableSelect.value;
}

function getTableConfig() {
  const table = getSelectedTable();
  return CRUD_CONFIG[table];
}

/* =========================================
   LOAD RECORDS
========================================= */

async function loadCrudRecords() {
  const table = getSelectedTable();
  const search = crudSearch.value.trim();

  crudTableBody.innerHTML = `
    <tr>
      <td colspan="100%">Veriler yükleniyor...</td>
    </tr>
  `;

  try {
    const params = new URLSearchParams({
      table,
      search,
      page: currentPage,
      limit: pageSize,
    });

    const data = await crudRequest(`${CRUD_API}?${params}`);

    currentRecords = data.rows || [];

    renderCrudTable(currentRecords);

    const totalRecords = Number(
      data.record_count ?? data.total_records ?? currentRecords.length,
    );

    const totalPages = Number(
      data.total_pages ?? Math.max(1, Math.ceil(totalRecords / pageSize)),
    );

    crudRecordCount.textContent = `${totalRecords} kayıt`;

    renderCrudPagination(totalPages);
  } catch (error) {
    console.error("CRUD Load Error:", error);

    crudTableBody.innerHTML = `
      <tr>
        <td colspan="100%">Veriler yüklenemedi: ${escapeHTML(error.message)}</td>
      </tr>
    `;

    crudRecordCount.textContent = "0 kayıt";
    crudPagination.replaceChildren();

    showCrudToast(error.message, "error");
  }
}

/* =========================================
   HTML ESCAPE
========================================= */

function escapeHTML(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}

/* =========================================
   RENDER TABLE
========================================= */

function renderCrudTable(records) {
  crudTableHead.replaceChildren();
  crudTableBody.replaceChildren();

  const config = getTableConfig();

  if (!records.length) {
    crudTableBody.innerHTML = `
      <tr>
        <td colspan="100%">Kayıt bulunamadı.</td>
      </tr>
    `;
    return;
  }

  const columns = Object.keys(records[0]);

  const headerRow = document.createElement("tr");

  columns.forEach((column) => {
    const th = document.createElement("th");
    th.textContent = column;
    headerRow.appendChild(th);
  });

  const actionHeader = document.createElement("th");
  actionHeader.textContent = "İşlemler";
  headerRow.appendChild(actionHeader);

  crudTableHead.appendChild(headerRow);

  records.forEach((record) => {
    const row = document.createElement("tr");

    columns.forEach((column) => {
      const td = document.createElement("td");
      const value = record[column];

      if (typeof value === "boolean" || value === 0 || value === 1) {
        if (
          ["uzaktan_calisma", "hafta_sonu_mu", "sinav_donemi_mi"].includes(
            column,
          )
        ) {
          td.textContent = value ? "Evet" : "Hayır";
        } else {
          td.textContent = value ?? "-";
        }
      } else {
        td.textContent = value ?? "-";
      }

      row.appendChild(td);
    });

    const actionCell = document.createElement("td");

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.textContent = "Düzenle";
    editButton.className = "crud-action-btn crud-edit-btn";

    editButton.addEventListener("click", () => {
      openCrudModal("update", record);
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "Sil";
    deleteButton.className = "crud-action-btn crud-delete-btn";

    deleteButton.addEventListener("click", () => {
      deleteCrudRecord(record);
    });

    actionCell.append(editButton, deleteButton);
    row.appendChild(actionCell);

    crudTableBody.appendChild(row);
  });
}

/* =========================================
   PAGINATION
========================================= */

function renderCrudPagination(totalPages) {
  crudPagination.replaceChildren();

  if (totalPages <= 1) return;

  const createButton = (text, page, options = {}) => {
    const button = document.createElement("button");

    button.textContent = text;
    button.disabled = options.disabled || false;

    if (options.active) {
      button.classList.add("active");
    }

    button.addEventListener("click", () => {
      currentPage = page;
      loadCrudRecords();
    });

    crudPagination.appendChild(button);
  };

  const createDots = () => {
    const dots = document.createElement("span");
    dots.textContent = "...";
    dots.className = "pagination-dots";

    crudPagination.appendChild(dots);
  };

  // Previous
  createButton("Önceki", currentPage - 1, {
    disabled: currentPage <= 1,
  });

  // First page
  if (currentPage > 3) {
    createButton("1", 1);

    if (currentPage > 4) {
      createDots();
    }
  }

  // Pages around current page
  const startPage = Math.max(1, currentPage - 2);
  const endPage = Math.min(totalPages, currentPage + 2);

  for (let page = startPage; page <= endPage; page++) {
    createButton(page, page, {
      active: page === currentPage,
    });
  }

  // Last page
  if (currentPage < totalPages - 2) {
    if (currentPage < totalPages - 3) {
      createDots();
    }

    createButton(totalPages, totalPages);
  }

  // Next
  createButton("Sonraki", currentPage + 1, {
    disabled: currentPage >= totalPages,
  });
}

/* =========================================
   CREATE MODAL
========================================= */

function createCrudModal() {
  let modal = document.getElementById("crud-modal");

  if (modal) return modal;

  modal = document.createElement("div");
  modal.id = "crud-modal";

  modal.innerHTML = `
    <div class="crud-modal-content">
      <div class="crud-modal-header">
        <h3 id="crud-modal-title">Kayıt İşlemi</h3>
        <button type="button" id="crud-modal-close" aria-label="Kapat">&times;</button>
      </div>

      <form id="crud-modal-form">
        <div id="crud-modal-fields"></div>

        <div class="crud-modal-actions">
          <button type="button" id="crud-modal-cancel">İptal</button>
          <button type="submit" id="crud-modal-submit">Kaydet</button>
        </div>
      </form>
    </div>
  `;

  document.body.appendChild(modal);

  modal
    .querySelector("#crud-modal-close")
    .addEventListener("click", closeCrudModal);
  modal
    .querySelector("#crud-modal-cancel")
    .addEventListener("click", closeCrudModal);

  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeCrudModal();
  });

  modal
    .querySelector("#crud-modal-form")
    .addEventListener("submit", submitCrudForm);

  return modal;
}

/* =========================================
   MODAL STYLES
========================================= */

function addCrudModalStyles() {
  if (document.getElementById("crud-modal-styles")) return;

  const style = document.createElement("style");
  style.id = "crud-modal-styles";

  style.textContent = `
    #crud-modal {
      position: fixed;
      inset: 0;
      z-index: 10000;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(2, 6, 23, 0.8);
      backdrop-filter: blur(5px);
    }

    #crud-modal.open {
      display: flex;
    }

    .crud-modal-content {
      width: 100%;
      max-width: 550px;
      max-height: 85vh;
      overflow-y: auto;
      padding: 25px;
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 14px;
      box-shadow: 0 20px 60px rgba(0,0,0,.4);
    }

    .crud-modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 15px;
      margin-bottom: 24px;
    }

    .crud-modal-header h3 {
      color: #f8fafc;
      margin: 0;
    }

    #crud-modal-close {
      background: transparent;
      color: #94a3b8;
      font-size: 26px;
      padding: 2px 8px;
    }

    #crud-modal-fields {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }

    .crud-form-group {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }

    .crud-form-group.full-width {
      grid-column: 1 / -1;
    }

    .crud-form-group label {
      color: #cbd5e1;
      font-size: 12px;
      font-weight: 600;
    }

    .crud-form-group input {
      width: 100%;
      box-sizing: border-box;
      padding: 11px;
      background: #0f172a;
      border: 1px solid #334155;
      border-radius: 7px;
      color: #f8fafc;
    }

    .crud-form-group input[type="checkbox"] {
      width: 18px;
      height: 18px;
      accent-color: #3b82f6;
    }

    .crud-modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      margin-top: 25px;
    }

    #crud-modal-cancel {
      background: #334155;
    }

    #crud-modal-submit {
      background: #2563eb;
    }

    #crud-modal-submit:disabled {
      opacity: .5;
      cursor: not-allowed;
    }

    @media (max-width: 500px) {
      #crud-modal-fields {
        grid-template-columns: 1fr;
      }
    }
  `;

  document.head.appendChild(style);
}

/* =========================================
   OPEN MODAL
========================================= */

function openCrudModal(mode, record = null) {
  const table = getSelectedTable();
  const config = CRUD_CONFIG[table];

  const modal = createCrudModal();
  addCrudModalStyles();

  currentModalMode = mode;

  const title = modal.querySelector("#crud-modal-title");
  const fieldsContainer = modal.querySelector("#crud-modal-fields");
  const submitButton = modal.querySelector("#crud-modal-submit");

  title.textContent =
    mode === "insert"
      ? `Yeni ${config.title} Kaydı`
      : `${config.title} Kaydını Güncelle`;

  submitButton.textContent = mode === "insert" ? "Kayıt Ekle" : "Güncelle";

  fieldsContainer.replaceChildren();

  config.fields.forEach((field) => {
    const group = document.createElement("div");
    group.className = "crud-form-group";

    if (field.type !== "checkbox") {
      group.classList.add("full-width");
    }

    const label = document.createElement("label");
    label.htmlFor = `crud-field-${field.name}`;
    label.textContent = field.label;

    const input = document.createElement("input");
    input.id = `crud-field-${field.name}`;
    input.name = field.name;
    input.type = field.type;

    if (field.step) input.step = field.step;
    if (field.required) input.required = true;

    if (field.type === "checkbox") {
      input.checked = Boolean(record?.[field.name]);
    } else if (record && record[field.name] != null) {
      let value = record[field.name];
      if (field.type === "datetime-local") {
        const date = new Date(value);

        if (!Number.isNaN(date.getTime())) {
          const localDate = new Date(
            date.getTime() - date.getTimezoneOffset() * 60000,
          );

          value = localDate.toISOString().slice(0, 16);
        }
      } else if (field.type === "date") {
        value = String(value).slice(0, 10);
      }

      input.value = value;
    }

    group.append(label, input);
    fieldsContainer.appendChild(group);
  });

  modal.classList.add("open");
  modal.dataset.recordId = record?.[config.primaryKey] ?? "";
  modal.dataset.table = table;
}

/* =========================================
   CLOSE MODAL
========================================= */

function closeCrudModal() {
  const modal = document.getElementById("crud-modal");

  if (modal) {
    modal.classList.remove("open");
    modal.querySelector("#crud-modal-form").reset();
  }
}

/* =========================================
   FORM SUBMISSION
========================================= */

async function submitCrudForm(event) {
  event.preventDefault();

  const modal = document.getElementById("crud-modal");
  const table = modal.dataset.table;
  const config = CRUD_CONFIG[table];

  const form = event.currentTarget;
  const submitButton = modal.querySelector("#crud-modal-submit");

  const formData = new FormData(form);
  const payload = {};

  config.fields.forEach((field) => {
    const input = form.elements[field.name];

    if (field.type === "checkbox") {
      payload[field.name] = input.checked;
      return;
    }

    const value = input.value.trim();

    if (value === "") {
      payload[field.name] = null;
    } else if (field.type === "number") {
      payload[field.name] = Number(value);
    } else {
      payload[field.name] = value;
    }
  });

  submitButton.disabled = true;

  try {
    if (currentModalMode === "insert") {
      await crudRequest(CRUD_API, {
        method: "POST",
        body: JSON.stringify({
          table,
          data: payload,
        }),
      });

      showCrudToast("Yeni kayıt başarıyla eklendi.");
    } else {
      const recordId = modal.dataset.recordId;

      await crudRequest(`${CRUD_API}/${encodeURIComponent(recordId)}`, {
        method: "PUT",
        body: JSON.stringify({
          table,
          data: payload,
        }),
      });

      showCrudToast("Kayıt başarıyla güncellendi.");
    }

    closeCrudModal();
    await loadCrudRecords();
  } catch (error) {
    console.error("CRUD Save Error:", error);

    showCrudToast(error.message, "error");
  } finally {
    submitButton.disabled = false;
  }
}

/* =========================================
   DELETE RECORD
========================================= */

async function deleteCrudRecord(record) {
  const table = getSelectedTable();
  const config = CRUD_CONFIG[table];

  const recordId = record[config.primaryKey];

  const confirmed = confirm(
    `${config.title} tablosundaki ${recordId} ID numaralı kaydı silmek istediğinize emin misiniz?`,
  );

  if (!confirmed) return;

  try {
    await crudRequest(`${CRUD_API}/${encodeURIComponent(recordId)}`, {
      method: "DELETE",
      body: JSON.stringify({ table }),
    });

    showCrudToast("Kayıt başarıyla silindi.");

    await loadCrudRecords();
  } catch (error) {
    console.error("CRUD Delete Error:", error);
    showCrudToast(error.message, "error");
  }
}

/* =========================================
   EVENT LISTENERS
========================================= */

// Search button
crudSearchBtn.addEventListener("click", () => {
  currentPage = 1;
  loadCrudRecords();
});

// Enter key search
crudSearch.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    currentPage = 1;
    loadCrudRecords();
  }
});

// Table selection
crudTableSelect.addEventListener("change", () => {
  currentPage = 1;
  crudSearch.value = "";
  loadCrudRecords();
});

// Insert button
document.getElementById("open-insert-modal").addEventListener("click", () => {
  openCrudModal("insert");
});

// Update button
document.getElementById("open-update-modal").addEventListener("click", () => {
  const config = getTableConfig();

  if (!currentRecords.length) {
    showCrudToast("Güncellenecek kayıt bulunamadı.", "error");
    return;
  }

  const id = prompt(
    `Güncellenecek kaydın ${config.primaryKey} değerini girin:`,
  );

  if (id === null || id.trim() === "") return;

  const record = currentRecords.find(
    (item) => String(item[config.primaryKey]) === id.trim(),
  );

  if (!record) {
    showCrudToast("Kayıt mevcut sayfada bulunamadı.", "error");
    return;
  }

  openCrudModal("update", record);
});

// Delete button
document.getElementById("open-delete-modal").addEventListener("click", () => {
  const config = getTableConfig();

  if (!currentRecords.length) {
    showCrudToast("Silinecek kayıt bulunamadı.", "error");
    return;
  }

  const id = prompt(`Silinecek kaydın ${config.primaryKey} değerini girin:`);

  if (id === null || id.trim() === "") return;

  const record = currentRecords.find(
    (item) => String(item[config.primaryKey]) === id.trim(),
  );

  if (!record) {
    showCrudToast("Kayıt mevcut sayfada bulunamadı.", "error");
    return;
  }

  deleteCrudRecord(record);
});

/* =========================================
   INITIALIZATION
========================================= */

document.addEventListener("DOMContentLoaded", () => {
  loadCrudRecords();
});

/* =========================================
   BUSINESS RULES MANAGEMENT
========================================= */

const BUSINESS_RULES_API = "http://localhost:3000/api/business-rules";

const BUSINESS_RULES = [
  {
    id: "BR01",
    name: "Uyku Süresi Kontrolü",
    type: "CHECK",
    description: "Uyku süresi 0 ile 24 saat arasında olmalıdır.",
  },
  {
    id: "BR02",
    name: "Gece Kullanım Süresi",
    type: "CHECK",
    description: "Gece cihaz kullanım süresi negatif olamaz.",
  },
  {
    id: "BR03",
    name: "Aktivite Süresi Kontrolü",
    type: "CHECK",
    description: "Aktivite süresi negatif olamaz.",
  },
  {
    id: "BR04",
    name: "Cihaz Kullanım Süresi",
    type: "CHECK",
    description: "Cihaz kullanım süresi 0 ile 24 saat arasında olmalıdır.",
  },
  {
    id: "BR05",
    name: "Tekrarlanan Günlük Oturum",
    type: "UNIQUE",
    description:
      "Bir kullanıcı aynı tarihte birden fazla günlük oturum açamaz.",
  },
  {
    id: "BR06",
    name: "Kullanıcı Yaşı",
    type: "NOT NULL",
    description: "Kullanıcı yaşı boş bırakılamaz.",
  },
  {
    id: "BR07",
    name: "Kullanıcı Silme Bütünlüğü",
    type: "FOREIGN KEY",
    description: "Oturum kaydı bulunan kullanıcı doğrudan silinemez.",
  },
  {
    id: "BR08",
    name: "Gelecek Tarih Kontrolü",
    type: "TRIGGER",
    description: "Gelecek tarihli günlük oturum kaydedilemez.",
  },
  {
    id: "BR09",
    name: "Ekran Açma ve Bildirim Sayısı",
    type: "CHECK",
    description: "Ekran açma ve bildirim sayıları negatif olamaz.",
  },
  {
    id: "BR10",
    name: "Varsayılan Oturum Değerleri",
    type: "DEFAULT",
    description:
      "Hafta sonu ve sınav dönemi bilgileri varsayılan olarak 0 atanır.",
  },
];

const businessRulesBody = document.getElementById("business-rules-body");
const businessRuleResults = document.getElementById("business-rule-results");

const totalRulesElement = document.getElementById("total-rules");
const activeRulesElement = document.getElementById("active-rules");
const successfulTestsElement = document.getElementById("successful-tests");
const failedTestsElement = document.getElementById("failed-tests");

const runAllRuleTestsButton = document.getElementById("run-all-rule-tests");
const clearRuleResultsButton = document.getElementById("clear-rule-results");

let ruleResults = [];
let isRunningTests = false;

/* =========================================
   HELPER FUNCTIONS
========================================= */

function escapeRuleHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[char];
  });
}

/* =========================================
   RENDER RULES
========================================= */

function renderBusinessRules(ruleStatuses = {}) {
  businessRulesBody.replaceChildren();

  BUSINESS_RULES.forEach((rule, index) => {
    const status = ruleStatuses[rule.id] || "unknown";

    const statusLabels = {
      active: "Uygulandı",
      inactive: "Uygulanmadı",
      error: "Kontrol Hatası",
      unknown: "Kontrol Edilmedi",
    };

    const row = document.createElement("tr");

    row.innerHTML = `
      <td>${index + 1}</td>

      <td>
        <strong>${escapeRuleHtml(rule.name)}</strong>
      </td>

      <td>
        <span class="rule-type">
          ${escapeRuleHtml(rule.type)}
        </span>
      </td>

      <td>${escapeRuleHtml(rule.description)}</td>

      <td>
        <span class="rule-status ${status}">
          ${statusLabels[status] || statusLabels.unknown}
        </span>
      </td>

      <td>
        <button
          class="rule-test-btn"
          data-rule-id="${escapeRuleHtml(rule.id)}"
          ${isRunningTests ? "disabled" : ""}
        >
          Test Et
        </button>
      </td>
    `;

    businessRulesBody.appendChild(row);
  });
}

/* =========================================
   LOAD RULE STATUSES
========================================= */

async function loadBusinessRules() {
  try {
    const response = await fetch(BUSINESS_RULES_API);

    if (!response.ok) {
      throw new Error("İş kuralları yüklenemedi.");
    }

    const result = await response.json();

    const statuses = result.statuses || {};

    renderBusinessRules(statuses);

    totalRulesElement.textContent = BUSINESS_RULES.length;

    activeRulesElement.textContent = BUSINESS_RULES.filter(
      (rule) => statuses[rule.id] === "active",
    ).length;
  } catch (error) {
    console.error("Business Rules Load Error:", error);

    renderBusinessRules();

    activeRulesElement.textContent = "0";
  }
}

/* =========================================
   TEST RESULT RENDERING
========================================= */

function renderBusinessRuleResults() {
  businessRuleResults.replaceChildren();

  if (ruleResults.length === 0) {
    const emptyState = document.createElement("div");
    emptyState.className = "empty-state";
    emptyState.textContent = "Henüz test çalıştırılmadı.";

    businessRuleResults.appendChild(emptyState);
    return;
  }

  ruleResults.forEach((result) => {
    const item = document.createElement("div");
    item.className = "rule-result-item";

    const info = document.createElement("div");
    info.className = "rule-result-info";

    const heading = document.createElement("h3");
    heading.textContent = `${result.id} - ${result.name}`;

    const description = document.createElement("p");
    description.textContent = result.message;

    info.append(heading, description);

    const badge = document.createElement("span");
    badge.className = `test-result-status ${
      result.success ? "success" : "failed"
    }`;

    badge.textContent = result.success ? "BAŞARILI" : "BAŞARISIZ";

    item.append(info, badge);
    businessRuleResults.appendChild(item);
  });

  successfulTestsElement.textContent = ruleResults.filter(
    (result) => result.success,
  ).length;

  failedTestsElement.textContent = ruleResults.filter(
    (result) => !result.success,
  ).length;
}

/* =========================================
   RUN SINGLE TEST
========================================= */

async function runBusinessRuleTest(ruleId) {
  const rule = BUSINESS_RULES.find((item) => item.id === ruleId);

  if (!rule) return;

  try {
    const response = await fetch(
      `${BUSINESS_RULES_API}/test/${encodeURIComponent(ruleId)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      },
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Test çalıştırılamadı.");
    }

    ruleResults.unshift({
      id: rule.id,
      name: rule.name,
      success: result.success === true,
      message: result.message || "Test tamamlandı.",
    });
  } catch (error) {
    console.error("Business Rule Test Error:", error);

    ruleResults.unshift({
      id: rule.id,
      name: rule.name,
      success: false,
      message: error.message,
    });
  }

  renderBusinessRuleResults();
}

/* =========================================
   RUN ALL TESTS
========================================= */

async function runAllBusinessRuleTests() {
  if (isRunningTests) return;

  isRunningTests = true;
  runAllRuleTestsButton.disabled = true;
  runAllRuleTestsButton.textContent = "Testler Çalıştırılıyor...";

  renderBusinessRules();

  ruleResults = [];
  renderBusinessRuleResults();

  for (const rule of BUSINESS_RULES) {
    await runBusinessRuleTest(rule.id);
  }

  isRunningTests = false;

  runAllRuleTestsButton.disabled = false;
  runAllRuleTestsButton.textContent = "Tüm Testleri Çalıştır";

  await loadBusinessRules();
}

/* =========================================
   EVENT LISTENERS
========================================= */

businessRulesBody.addEventListener("click", async (event) => {
  const button = event.target.closest(".rule-test-btn");

  if (!button || isRunningTests) return;

  await runBusinessRuleTest(button.dataset.ruleId);
});

runAllRuleTestsButton.addEventListener("click", runAllBusinessRuleTests);

clearRuleResultsButton.addEventListener("click", () => {
  ruleResults = [];
  renderBusinessRuleResults();
});

/* =========================================
   INITIALIZATION
========================================= */

document.addEventListener("DOMContentLoaded", () => {
  totalRulesElement.textContent = BUSINESS_RULES.length;
  renderBusinessRules();
  renderBusinessRuleResults();
  loadBusinessRules();
});
