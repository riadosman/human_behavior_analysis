let sleepTrendChart = null;

async function loadSleepTrend() {
  try {
    const response = await fetch(
      "http://localhost:3000/api/charts/sleep-usage-trend",
    );

    if (!response.ok) {
      throw new Error("API verileri alınamadı.");
    }

    const data = await response.json();

    const ctx = document.getElementById("chartSleepTrend").getContext("2d");

    if (window.sleepTrendChart) {
      window.sleepTrendChart.destroy();
    }

    window.sleepTrendChart = new Chart(ctx, {
      type: "line",

      data: {
        labels: data.labels,

        datasets: [
          {
            label: "Ortalama Uyku Süresi",
            data: data.sleepValues,

            borderColor: "#4fb8ae",
            backgroundColor: "rgba(79, 184, 174, 0.12)",

            borderWidth: 2.5,
            pointRadius: 2,
            pointHoverRadius: 6,

            tension: 0.35,
            fill: false,

            yAxisID: "y",
          },
          {
            label: "Ortalama Gece Kullanımı",
            data: data.usageValues,

            borderColor: "#ed9070",
            backgroundColor: "rgba(237, 144, 112, 0.12)",

            borderWidth: 2.5,
            borderDash: [6, 4],

            pointRadius: 2,
            pointHoverRadius: 6,

            tension: 0.35,
            fill: false,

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
            position: "top",
            labels: {
              usePointStyle: true,
              padding: 20,
            },
          },

          tooltip: {
            callbacks: {
              label: function (context) {
                return `${context.dataset.label}: ${context.parsed.y.toFixed(2)} saat`;
              },
            },
          },
        },

        scales: {
          x: {
            title: {
              display: true,
              text: "Tarih",
            },

            ticks: {
              maxTicksLimit: 12,
              maxRotation: 0,
            },
          },

          y: {
            type: "linear",
            position: "left",

            min: 6.4,
            max: 6.8,

            title: {
              display: true,
              text: "Uyku Süresi (Saat)",
              color: "#4fb8ae",
            },

            ticks: {
              stepSize: 0.1,
            },
          },

          y1: {
            type: "linear",
            position: "right",

            min: 1.8,
            max: 2.0,

            title: {
              display: true,
              text: "Gece Kullanımı (Saat)",
              color: "#ed9070",
            },

            ticks: {
              stepSize: 0.05,
            },

            grid: {
              drawOnChartArea: false,
            },
          },
        },
      },
    });
  } catch (error) {
    console.error("Sleep trend error:", error);
  }
}

loadSleepTrend();
// document.addEventListener("DOMContentLoaded", loadSleepTrend);

async function loadKPIs() {
  try {
    const response = await fetch("http://localhost:3000/api/kpis");

    if (!response.ok) {
      throw new Error("KPI verileri alınamadı.");
    }

    const data = await response.json();

    document.getElementById("toplam-kullanici").textContent = Number(
      data.toplam_kullanici,
    ).toLocaleString("tr-TR");

    document.getElementById("ort-uyku").textContent = `${data.ort_uyku} Saat`;

    document.getElementById("ort-wellbeing").textContent = data.ort_wellbeing;

    document.getElementById("baskin-aktivite").textContent =
      data.baskin_aktivite;

    document.getElementById("yuksek-bagimlilik").textContent = Number(
      data.yuksek_bagimlilik,
    ).toLocaleString("tr-TR");
  } catch (error) {
    console.error("Dashboard KPI hatası:", error);
  }
}

async function loadWellbeingByJob() {
  try {
    const response = await fetch(
      "http://localhost:3000/api/charts/wellbeing-by-job",
    );

    if (!response.ok) {
      throw new Error("API verileri alınamadı.");
    }

    const jobData = await response.json();

    new Chart(document.getElementById("chartStressByJob"), {
      type: "bar",
      data: {
        labels: jobData.labels,
        datasets: [
          {
            label: "Ortalama Wellbeing Skoru",
            data: jobData.values,
            backgroundColor: "rgba(79, 184, 174, 0.75)",
            borderColor: "#4fb8ae",
            borderWidth: 1,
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
          tooltip: {
            callbacks: {
              label: (context) => `Wellbeing: ${context.raw}`,
            },
          },
        },
        scales: {
          y: {
            min: 51,
            max: 52,
            title: {
              display: true,
              text: "Ortalama Wellbeing Skoru",
            },
          },
          x: {
            ticks: {
              maxRotation: 35,
              minRotation: 0,
            },
          },
        },
      },
    });
  } catch (error) {
    console.error("Wellbeing grafiği hatası:", error);
  }
}

const API_URL = "http://localhost:3000/api";

let selectedQueryId = null;

// HTML elemanları
const queryList = document.getElementById("query-list");
const sqlCode = document.querySelector("#sql-code code");
const queryTitle = document.getElementById("selected-query-title");
const recordCount = document.getElementById("record-count");
const queryStatus = document.getElementById("query-status");
const resultTable = document.getElementById("query-result-table");

// 1. Hazır sorguları API'den getir
async function loadQueries() {
  try {
    const response = await fetch(`${API_URL}/queries`);

    if (!response.ok) {
      throw new Error("Sorgu listesi alınamadı.");
    }

    const queries = await response.json();

    queryList.replaceChildren();

    queries.forEach((query) => {
      const item = document.createElement("div");
      item.className = "query-item";

      const info = document.createElement("div");
      info.className = "query-info";

      const title = document.createElement("h4");
      title.textContent = `${query.id}. ${query.ad}`;

      const techContainer = document.createElement("div");
      techContainer.className = "query-tech";

      query.teknik.split(",").forEach((tech) => {
        const tag = document.createElement("span");
        tag.textContent = tech.trim();
        techContainer.appendChild(tag);
      });

      info.append(title, techContainer);

      const actions = document.createElement("div");
      actions.className = "query-actions";

      const viewButton = document.createElement("button");
      viewButton.className = "btn-view";
      viewButton.textContent = "SQL Kodunu Gör";

      viewButton.addEventListener("click", () => {
        showQuery(query.id);
      });

      const runButton = document.createElement("button");
      runButton.className = "btn-run";
      runButton.textContent = "Canlı Çalıştır";

      runButton.addEventListener("click", () => {
        runQuery(query.id);
      });

      actions.append(viewButton, runButton);
      item.append(info, actions);

      queryList.appendChild(item);
    });
  } catch (error) {
    queryList.textContent = error.message;
    console.error(error);
  }
}

// 2. SQL kodunu görüntüle
async function showQuery(id) {
  try {
    const response = await fetch(`${API_URL}/run-query/${id}`);

    if (!response.ok) {
      throw new Error("SQL kodu alınamadı.");
    }

    const result = await response.json();

    selectedQueryId = id;

    queryTitle.textContent = result.ad;
    sqlCode.textContent = result.sql;
  } catch (error) {
    console.error(error);
    queryStatus.textContent = "Hata";
  }
}

// 3. SQL sorgusunu canlı çalıştır
async function runQuery(id) {
  try {
    selectedQueryId = id;

    queryStatus.textContent = "Çalıştırılıyor...";
    recordCount.textContent = "-";

    const response = await fetch(`${API_URL}/run-query/${id}`);

    if (!response.ok) {
      throw new Error("Sorgu çalıştırılamadı.");
    }

    const result = await response.json();

    // SQL kodu ve başlık
    queryTitle.textContent = result.ad;
    sqlCode.textContent = result.sql;

    // Sonuç bilgileri
    recordCount.textContent = result.kayit_sayisi.toLocaleString("tr-TR");

    queryStatus.textContent = "Başarılı";

    // Sonuç tablosunu oluştur
    renderResultTable(result.data);
  } catch (error) {
    queryStatus.textContent = "Hata";
    console.error("SQL çalıştırma hatası:", error);
  }
}

// 4. Dinamik HTML tablosu oluştur
function renderResultTable(data) {
  const thead = resultTable.querySelector("thead");
  const tbody = resultTable.querySelector("tbody");

  thead.replaceChildren();
  tbody.replaceChildren();

  if (!data || data.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.textContent = "Sorgu sonucunda kayıt bulunamadı.";
    row.appendChild(cell);
    tbody.appendChild(row);

    return;
  }

  // Kolon isimlerini oluştur
  const headerRow = document.createElement("tr");

  Object.keys(data[0]).forEach((column) => {
    const th = document.createElement("th");
    th.textContent = column;
    headerRow.appendChild(th);
  });

  thead.appendChild(headerRow);

  // Satırları oluştur
  data.forEach((record) => {
    const row = document.createElement("tr");

    Object.values(record).forEach((value) => {
      const td = document.createElement("td");

      td.textContent =
        value === null || value === undefined
          ? "-"
          : value instanceof Date
            ? value.toLocaleString("tr-TR")
            : String(value);

      row.appendChild(td);
    });

    tbody.appendChild(row);
  });
}

// Sayfa açıldığında sorguları yükle
document.addEventListener("DOMContentLoaded", loadQueries);
document.addEventListener("DOMContentLoaded", loadWellbeingByJob);
document.addEventListener("DOMContentLoaded", loadKPIs);

// Sidebar Sekme Geçiş Mantığı (SPA)
const navItems = document.querySelectorAll(".nav-item");
const sections = document.querySelectorAll(".page-section");

navItems.forEach((item) => {
  item.addEventListener("click", () => {
    // Aktif menü sınıfını güncelle
    navItems.forEach((nav) => nav.classList.remove("active"));
    item.classList.add("active");

    // İlgili bölümü göster
    const targetId = item.getAttribute("data-target");
    sections.forEach((sec) => {
      sec.classList.remove("active");
      if (sec.id === targetId) {
        sec.classList.add("active");
      }
    });
  });
});

async function loadActivityShare() {
  try {
    const response = await fetch(
      "http://localhost:3000/api/charts/activity-share",
    );

    if (!response.ok) {
      throw new Error("Aktivite verileri alınamadı.");
    }

    const data = await response.json();

    const canvas = document.getElementById("chartActivityShare");

    if (!canvas) return;

    if (window.activityShareChart) {
      window.activityShareChart.destroy();
    }

    const colors = [
      "#4fb8ae",
      "#8b7fd9",
      "#ed9070",
      "#737877",
      "#e5bd65",
      "#6b9ed1",
      "#d17fa5",
      "#8cba8b",
      "#b59a80",
      "#9b9ba8",
    ];

    window.activityShareChart = new Chart(canvas, {
      type: "doughnut",

      data: {
        labels: data.labels,

        datasets: [
          {
            data: data.values,

            backgroundColor: data.labels.map(
              (_, index) => colors[index % colors.length],
            ),

            borderWidth: 2,
            borderColor: "#ffffff",

            hoverOffset: 12,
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
              usePointStyle: true,
              padding: 18,
            },
          },

          tooltip: {
            callbacks: {
              label: function (context) {
                const index = context.dataIndex;

                const percentage = data.values[index];
                const minutes = data.durations[index];

                const hours = (minutes / 60).toFixed(2);

                return [
                  `${context.label}: ${percentage}%`,
                  `Toplam Süre: ${hours} saat`,
                ];
              },
            },
          },
        },
      },
    });

    // Kategori özetlerini oluştur
    const summary = document.getElementById("activityShareSummary");

    summary.innerHTML = data.labels
      .map((label, index) => {
        const color = colors[index % colors.length];
        const hours = (data.durations[index] / 60).toFixed(2);

        return `
                <div class="activity-summary-item">
                    <span class="activity-color-dot"
                          style="background-color: ${color}">
                    </span>

                    <span>${label}</span>

                    <strong>${data.values[index]}%</strong>

                    <span>${hours} saat</span>
                </div>
            `;
      })
      .join("");
  } catch (error) {
    console.error("Activity Share Chart Error:", error);
  }
}

loadActivityShare();
async function loadScreenStressChart() {
  try {
    const response = await fetch(
      "http://localhost:3000/api/charts/screen-addiction",
    );
    const data = await response.json();

    const ctx = document.getElementById("chartScreenStress").getContext("2d");

    if (window.screenStressChart) {
      window.screenStressChart.destroy();
    }

    window.screenStressChart = new Chart(ctx, {
      type: "scatter",

      data: {
        datasets: [
          {
            label: "Ortalama Dijital Bağımlılık",

            data: data.points,

            backgroundColor: "#4fb8ae",
            borderColor: "#4fb8ae",

            pointRadius: 6,
            pointHoverRadius: 9,
          },
        ],
      },

      options: {
        responsive: true,
        maintainAspectRatio: false,

        plugins: {
          tooltip: {
            callbacks: {
              label: function (context) {
                const point = context.raw;

                return [
                  `Ekran Süresi: ${point.x.toFixed(1)} saat`,
                  `Ortalama Bağımlılık: ${point.y}`,
                  `Oturum Sayısı: ${point.count}`,
                ];
              },
            },
          },
        },

        scales: {
          x: {
            title: {
              display: true,
              text: "Ekran Süresi (Saat)",
            },
          },

          y: {
            title: {
              display: true,
              text: "Ortalama Dijital Bağımlılık Skoru",
            },
            beginAtZero: true,
          },
        },
      },
    });
  } catch (error) {
    console.error("Chart Error:", error);
  }
}

loadScreenStressChart();
let activityIntensityChart = null;

async function loadActivityHeatmap() {
  const container = document.getElementById("activityHeatmap");
  const errorElement = document.getElementById("activityHeatmapError");

  try {
    errorElement.textContent = "";

    const response = await fetch(
      "http://localhost:3000/api/charts/activity-heatmap",
    );

    if (!response.ok) {
      throw new Error("Heatmap verileri alınamadı.");
    }

    const data = await response.json();

    if (!data.activities.length || !data.records.length) {
      container.textContent = "Gösterilecek veri bulunamadı.";
      return;
    }

    const values = data.records.map((item) => item.minutes);
    const maxValue = Math.max(...values);

    const grid = document.createElement("div");
    grid.className = "heatmap-grid";

    function createCell(text, className, background, color) {
      const cell = document.createElement("div");
      cell.className = `heatmap-cell ${className}`;
      cell.textContent = text;

      if (background) cell.style.backgroundColor = background;
      if (color) cell.style.color = color;

      return cell;
    }

    grid.appendChild(createCell("Aktivite", "heatmap-header", null, null));

    data.days.forEach((day) => {
      grid.appendChild(createCell(day, "heatmap-header", null, null));
    });

    data.activities.forEach((activity) => {
      grid.appendChild(createCell(activity, "heatmap-label", null, null));

      for (let day = 0; day < 7; day++) {
        const record = data.records.find(
          (item) => item.activity === activity && item.day === day,
        );

        const minutes = record ? record.minutes : 0;
        const intensity = maxValue > 0 ? minutes / maxValue : 0;

        const red = Math.round(232 - intensity * 209);
        const green = Math.round(245 - intensity * 143);
        const blue = Math.round(243 - intensity * 148);

        const background = `rgb(${red}, ${green}, ${blue})`;
        const textColor = intensity > 0.55 ? "#ffffff" : "#263238";

        const cell = createCell(
          minutes.toLocaleString("tr-TR"),
          "heatmap-cell",
          background,
          textColor,
        );

        cell.title = record
          ? `${activity} – ${data.days[day]}: ${minutes.toLocaleString("tr-TR")} dakika`
          : `${activity} – ${data.days[day]}: Kayıt yok`;

        grid.appendChild(cell);
      }
    });

    container.replaceChildren(grid);
  } catch (error) {
    console.error("Activity heatmap error:", error);

    errorElement.textContent = "Heatmap yüklenirken bir hata oluştu.";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadActivityHeatmap();
});
function applyDashboardFilters(request, filters, aliases = {}) {
  const conditions = [];

  const sessionAlias = aliases.session || "go";
  const userAlias = aliases.user || "k";

  const { startDate, endDate, ageGroup, gender, job } = filters;

  // Date range
  if (startDate) {
    request.input("startDate", sql.Date, startDate);

    conditions.push(`${sessionAlias}.kayit_tarihi >= @startDate`);
  }

  if (endDate) {
    request.input("endDate", sql.Date, endDate);

    conditions.push(`${sessionAlias}.kayit_tarihi <= @endDate`);
  }

  // Age group
  const ageRanges = {
    "18-24": [18, 24],
    "25-34": [25, 34],
    "35-44": [35, 44],
    "45+": [45, null],
  };

  if (ageGroup && ageRanges[ageGroup]) {
    const [minAge, maxAge] = ageRanges[ageGroup];

    request.input("minAge", sql.Int, minAge);

    conditions.push(`${userAlias}.yas >= @minAge`);

    if (maxAge !== null) {
      request.input("maxAge", sql.Int, maxAge);

      conditions.push(`${userAlias}.yas <= @maxAge`);
    }
  }

  // Gender
  if (gender) {
    request.input("gender", sql.NVarChar(20), gender);

    conditions.push(`${userAlias}.cinsiyet = @gender`);
  }

  // Job
  if (job) {
    const jobId = Number(job);

    if (!Number.isInteger(jobId) || jobId <= 0) {
      throw new Error("Geçersiz meslek seçimi.");
    }

    request.input("jobId", sql.Int, jobId);

    conditions.push(`${userAlias}.meslek_id = @jobId`);
  }

  return conditions.length ? " AND " + conditions.join(" AND ") : "";
}
