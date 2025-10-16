// Professional Excel Export Service for IoT Water Tank Monitoring System
// Generates beautifully formatted Excel reports for final year project

import { WaterLevelData, HistoricalData } from "./thingspeakService";
import { UsageSummary, WaterUsageData } from "./usageService";
import thingSpeakService from "./thingspeakService";

interface ExportResult {
  success: boolean;
  filename?: string;
  error?: string;
}

class ExcelExportService {
  private generateTimestamp(): string {
    const now = new Date();
    const date = now.toLocaleDateString("en-GB").replace(/\//g, "-");
    const time = now
      .toLocaleTimeString("en-GB", { hour12: false })
      .replace(/:/g, "");
    return `${date}_${time}`;
  }

  private formatDate(date: string | Date): string {
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }

  private formatDateTime(date: string | Date): string {
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, "0");
    const minutes = String(d.getMinutes()).padStart(2, "0");
    return `${day}/${month}/${year}, ${hours}:${minutes}`;
  }

  private getAlertStatus(waterLevel: number, pumpStatus: string): string {
    if (waterLevel < 10) return "Critical Low Water";
    if (waterLevel < 20) return "Low Water";
    if (waterLevel > 95) return "Tank Full";
    if (pumpStatus === "ON" && waterLevel > 85) return "Pump Override";
    return "Normal";
  }

  private calculateUsageSinceLastReading(
    currentLevel: number,
    previousLevel: number,
    tankCapacity: number
  ): number {
    if (previousLevel <= currentLevel) return 0;
    const levelDifference = previousLevel - currentLevel;
    return Math.round((levelDifference / 100) * tankCapacity);
  }

  async exportToExcel(
    waterData: WaterLevelData,
    historicalData: HistoricalData[],
    usageSummary: UsageSummary,
    historicalUsage: WaterUsageData[]
  ): Promise<ExportResult> {
    try {
      // Fetch MORE historical data from ThingSpeak for export (last 7 days or 8000 records max)
      console.log("Fetching comprehensive historical data from ThingSpeak...");
      const comprehensiveData = await thingSpeakService.getHistoricalData(
        168,
        true
      ); // 7 days * 24 hours

      const XLSX = await import("xlsx");
      const workbook = XLSX.utils.book_new();
      const timestamp = this.generateTimestamp();

      // Sheet 1: Cover Page / Summary
      this.createCoverSheet(
        workbook,
        XLSX,
        waterData,
        usageSummary,
        comprehensiveData.length
      );

      // Sheet 2: Raw Sensor Data (Real ThingSpeak Data)
      this.createRawDataSheet(workbook, XLSX, comprehensiveData, waterData);

      // Sheet 3: Daily Analysis
      this.createDailyAnalysisSheet(
        workbook,
        XLSX,
        comprehensiveData,
        waterData
      );

      // Sheet 4: Statistical Summary
      this.createStatisticalSheet(workbook, XLSX, comprehensiveData, waterData);

      // Generate and save the Excel file
      const filename = `IoT_WaterTank_Report_${timestamp}.xlsx`;
      XLSX.writeFile(workbook, filename);

      return {
        success: true,
        filename: filename,
      };
    } catch (error) {
      console.error("Excel export error:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown export error",
      };
    }
  }

  private createCoverSheet(
    workbook: any,
    XLSX: any,
    waterData: WaterLevelData,
    usageSummary: UsageSummary,
    dataPointsCount: number
  ) {
    const currentDate = this.formatDateTime(new Date());
    const currentVolume = Math.round(
      (waterData.waterLevel / 100) * waterData.tankCapacity
    );

    const coverData = [
      ["IoT WATER TANK MONITORING SYSTEM"],
      ["Final Year Project Report - Data Analysis"],
      [],
      ["SYSTEM INFORMATION"],
      ["ThingSpeak Channel ID:", "3035826"],
      ["Report Generated:", currentDate],
      ["Tank Capacity:", `${waterData.tankCapacity.toLocaleString()} Liters`],
      ["Total Data Points:", dataPointsCount],
      [],
      ["CURRENT STATUS"],
      ["Current Water Level:", `${waterData.waterLevel}%`],
      ["Current Volume:", `${currentVolume.toLocaleString()} Liters`],
      ["Pump Status:", waterData.pumpStatus],
      [
        "System Status:",
        this.getAlertStatus(waterData.waterLevel, waterData.pumpStatus),
      ],
      ["Last Update:", waterData.lastUpdate],
      [],
      waterData.temperature
        ? ["Temperature:", `${waterData.temperature.toFixed(1)}°C`]
        : [],
      waterData.batteryLevel
        ? ["Battery Level:", `${waterData.batteryLevel}%`]
        : [],
      waterData.wifiSignal ? ["WiFi Signal:", `${waterData.wifiSignal}%`] : [],
      [],
      ["USAGE SUMMARY"],
      ["Today's Usage:", `${usageSummary.daily.usage.toLocaleString()} L`],
      ["Monthly Usage:", `${usageSummary.monthly.usage.toLocaleString()} L`],
      ["Yearly Usage:", `${usageSummary.yearly.usage.toLocaleString()} L`],
      [
        "Average Daily:",
        `${usageSummary.yearly.averageDaily.toLocaleString()} L`,
      ],
      [],
      ["REPORT CONTENTS"],
      ["Sheet 1: Cover Page (This Sheet)"],
      ["Sheet 2: Raw Sensor Data from ThingSpeak"],
      ["Sheet 3: Daily Analysis"],
      ["Sheet 4: Statistical Summary"],
      [],
      ["Note: All data is fetched in real-time from ThingSpeak IoT Platform"],
    ].filter((row) => row.length > 0);

    const sheet = XLSX.utils.aoa_to_sheet(coverData);

    // Set column widths
    sheet["!cols"] = [{ width: 30 }, { width: 30 }];

    // Merge cells for title
    sheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }, // Title
      { s: { r: 1, c: 0 }, e: { r: 1, c: 1 } }, // Subtitle
    ];

    XLSX.utils.book_append_sheet(workbook, sheet, "Cover Page");
  }

  private createRawDataSheet(
    workbook: any,
    XLSX: any,
    historicalData: HistoricalData[],
    waterData: WaterLevelData
  ) {
    const headers = [
      ["REAL-TIME SENSOR DATA FROM THINGSPEAK"],
      [
        `Total Records: ${historicalData.length} | Channel: 3035826 | Tank Capacity: ${waterData.tankCapacity}L`,
      ],
      [],
      [
        "Date/Time",
        "Water Level (%)",
        "Volume (Liters)",
        "Usage Since Last (L)",
        "Pump Status",
        "Alert/Status",
      ],
    ];

    const dataRows = historicalData.map((current, index) => {
      const previous = index > 0 ? historicalData[index - 1] : null;
      const currentVolume = Math.round(
        (current.level / 100) * waterData.tankCapacity
      );
      const usageSinceLastReading = previous
        ? this.calculateUsageSinceLastReading(
            current.level,
            previous.level,
            waterData.tankCapacity
          )
        : 0;
      const pumpStatus =
        previous && current.level > previous.level + 2 ? "ON" : "OFF";

      return [
        current.time,
        current.level,
        currentVolume,
        usageSinceLastReading > 0 ? usageSinceLastReading : "–",
        pumpStatus,
        this.getAlertStatus(current.level, pumpStatus),
      ];
    });

    const allData = [...headers, ...dataRows];
    const sheet = XLSX.utils.aoa_to_sheet(allData);

    // Set column widths
    sheet["!cols"] = [
      { width: 20 }, // Date/Time
      { width: 15 }, // Water Level
      { width: 18 }, // Volume
      { width: 20 }, // Usage
      { width: 15 }, // Pump Status
      { width: 20 }, // Alert
    ];

    // Freeze header rows
    sheet["!freeze"] = { xSplit: 0, ySplit: 4 };

    // Merge title cells
    sheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
    ];

    XLSX.utils.book_append_sheet(workbook, sheet, "Raw Sensor Data");
  }

  private createDailyAnalysisSheet(
    workbook: any,
    XLSX: any,
    historicalData: HistoricalData[],
    waterData: WaterLevelData
  ) {
    // Group data by date
    const dailyGroups: { [key: string]: HistoricalData[] } = {};

    historicalData.forEach((entry) => {
      // Extract date from the time string (format: "DD/MM/YYYY, HH:MM")
      const dateMatch = entry.time.match(/(\d{2}\/\d{2}\/\d{4})/);
      const dateKey = dateMatch ? dateMatch[1] : entry.time.split(",")[0];

      if (!dailyGroups[dateKey]) {
        dailyGroups[dateKey] = [];
      }
      dailyGroups[dateKey].push(entry);
    });

    const headers = [
      ["DAILY WATER USAGE ANALYSIS"],
      [`Analysis Period: ${Object.keys(dailyGroups).length} Days`],
      [],
      [
        "Date",
        "Avg Level (%)",
        "Min Level (%)",
        "Max Level (%)",
        "Total Records",
        "Est. Daily Usage (L)",
        "Status",
      ],
    ];

    const dataRows = Object.entries(dailyGroups)
      .sort(([a], [b]) => {
        // Sort by date
        const [dayA, monthA, yearA] = a.split("/").map(Number);
        const [dayB, monthB, yearB] = b.split("/").map(Number);
        return (
          new Date(yearA, monthA - 1, dayA).getTime() -
          new Date(yearB, monthB - 1, dayB).getTime()
        );
      })
      .map(([date, entries]) => {
        const levels = entries.map((e) => e.level);
        const avgLevel = Math.round(
          levels.reduce((a, b) => a + b, 0) / levels.length
        );
        const minLevel = Math.min(...levels);
        const maxLevel = Math.max(...levels);
        const levelDrop = maxLevel - minLevel;
        const estimatedUsage = Math.round(
          (levelDrop / 100) * waterData.tankCapacity
        );

        return [
          date,
          avgLevel,
          minLevel,
          maxLevel,
          entries.length,
          estimatedUsage > 0 ? estimatedUsage : "–",
          avgLevel < 20 ? "Low" : avgLevel > 80 ? "High" : "Normal",
        ];
      });

    // Add summary statistics
    const allLevels = historicalData.map((e) => e.level);
    const avgLevel = Math.round(
      allLevels.reduce((a, b) => a + b, 0) / allLevels.length
    );

    const summaryRows = [
      [],
      ["SUMMARY STATISTICS"],
      ["Total Days Analyzed:", Object.keys(dailyGroups).length],
      ["Total Data Points:", historicalData.length],
      ["Average Water Level:", `${avgLevel}%`],
      ["Minimum Level Recorded:", `${Math.min(...allLevels)}%`],
      ["Maximum Level Recorded:", `${Math.max(...allLevels)}%`],
    ];

    const allData = [...headers, ...dataRows, ...summaryRows];
    const sheet = XLSX.utils.aoa_to_sheet(allData);

    sheet["!cols"] = [
      { width: 15 },
      { width: 15 },
      { width: 15 },
      { width: 15 },
      { width: 15 },
      { width: 20 },
      { width: 12 },
    ];

    sheet["!freeze"] = { xSplit: 0, ySplit: 4 };

    sheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 6 } },
    ];

    XLSX.utils.book_append_sheet(workbook, sheet, "Daily Analysis");
  }

  private createStatisticalSheet(
    workbook: any,
    XLSX: any,
    historicalData: HistoricalData[],
    waterData: WaterLevelData
  ) {
    const levels = historicalData.map((e) => e.level);
    const volumes = levels.map((l) =>
      Math.round((l / 100) * waterData.tankCapacity)
    );

    // Statistical calculations
    const mean = levels.reduce((a, b) => a + b, 0) / levels.length;
    const sortedLevels = [...levels].sort((a, b) => a - b);
    const median = sortedLevels[Math.floor(sortedLevels.length / 2)];
    const variance =
      levels.reduce((sum, level) => sum + Math.pow(level - mean, 2), 0) /
      levels.length;
    const stdDev = Math.sqrt(variance);

    // Count status occurrences
    const criticalCount = levels.filter((l) => l < 10).length;
    const lowCount = levels.filter((l) => l >= 10 && l < 20).length;
    const normalCount = levels.filter((l) => l >= 20 && l <= 95).length;
    const fullCount = levels.filter((l) => l > 95).length;

    const statisticalData = [
      ["STATISTICAL ANALYSIS & INSIGHTS"],
      [`Based on ${historicalData.length} sensor readings from ThingSpeak`],
      [],
      ["DESCRIPTIVE STATISTICS"],
      ["Metric", "Value"],
      ["Mean Water Level", `${mean.toFixed(2)}%`],
      ["Median Water Level", `${median}%`],
      ["Standard Deviation", `${stdDev.toFixed(2)}%`],
      ["Minimum Level", `${Math.min(...levels)}%`],
      ["Maximum Level", `${Math.max(...levels)}%`],
      ["Range", `${Math.max(...levels) - Math.min(...levels)}%`],
      [],
      ["VOLUME STATISTICS"],
      [
        "Mean Volume",
        `${Math.round(
          (mean / 100) * waterData.tankCapacity
        ).toLocaleString()} L`,
      ],
      ["Minimum Volume", `${Math.min(...volumes).toLocaleString()} L`],
      ["Maximum Volume", `${Math.max(...volumes).toLocaleString()} L`],
      [],
      ["STATUS DISTRIBUTION"],
      ["Status", "Count", "Percentage"],
      [
        "Critical (< 10%)",
        criticalCount,
        `${((criticalCount / levels.length) * 100).toFixed(1)}%`,
      ],
      [
        "Low (10-20%)",
        lowCount,
        `${((lowCount / levels.length) * 100).toFixed(1)}%`,
      ],
      [
        "Normal (20-95%)",
        normalCount,
        `${((normalCount / levels.length) * 100).toFixed(1)}%`,
      ],
      [
        "Full (> 95%)",
        fullCount,
        `${((fullCount / levels.length) * 100).toFixed(1)}%`,
      ],
      [],
      ["OPERATIONAL INSIGHTS"],
      ["Data Collection Period", `${historicalData.length} readings`],
      [
        "System Reliability",
        `${((levels.length / historicalData.length) * 100).toFixed(1)}%`,
      ],
      ["Average Availability", normalCount > 0 ? "Good" : "Needs Attention"],
      [],
      ["RECOMMENDATIONS"],
      criticalCount > 0
        ? [
            "Critical Alert:",
            `${criticalCount} instances of critical low water detected`,
          ]
        : [],
      lowCount > levels.length * 0.2
        ? [
            "Warning:",
            "Frequent low water levels - consider increasing refill frequency",
          ]
        : [],
      mean < 30
        ? ["Suggestion:", "Average water level is low - monitor usage patterns"]
        : [],
      mean > 70 ? ["Status:", "Good water availability maintained"] : [],
    ].filter((row) => row.length > 0);

    const sheet = XLSX.utils.aoa_to_sheet(statisticalData);

    sheet["!cols"] = [{ width: 30 }, { width: 20 }, { width: 20 }];

    sheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 2 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 2 } },
    ];

    XLSX.utils.book_append_sheet(workbook, sheet, "Statistical Analysis");
  }
}

export default new ExcelExportService();
