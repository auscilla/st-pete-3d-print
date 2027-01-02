/**
 * St. Pete 3D Print — single source of tunable business, printer, and pricing values.
 *
 * Browser pages and Node tests both import this file. Keep it free of DOM APIs.
 *
 * Pricing rule (material only, then markup):
 *   effectiveVolumeCm3 = meshVolumeCm3 * effectiveFillFactor
 *   weightGrams        = effectiveVolumeCm3 * densityGPerCm3
 *   materialCost       = (weightGrams / 1000) * costPerKg
 *   markupAmount       = materialCost * (markupPercent / 100)
 *   totalQuote         = materialCost + markupAmount
 *                      = materialCost * (1 + markupPercent / 100)
 *
 * With markupPercent = 150, totalQuote = 2.5 × materialCost.
 */

export const CONFIG = {
  business: {
    name: "St. Pete 3D Print",
    legalName: "Type AA, LLC",
    makerName: "Aaron Uscilla",
    url: "https://stpete3dprint.com/",
    tagline: "Small, fast-turnaround rush 3D printing in St. Petersburg, FL",
    serviceArea: "St. Petersburg, FL, Pinellas County, and Tampa Bay",
    city: "St. Petersburg",
    region: "FL",
    regionName: "Florida",
    county: "Pinellas County",
    metro: "Tampa Bay",
    country: "US",
    /**
     * Public inbox shown in the footer and used for the mailto: fallback.
     */
    contactEmail: "aaron@uscilla.com",
    /**
     * Optional public phone number. Leave blank rather than publishing a placeholder.
     */
    phone: "",
    /**
     * Zapier catch hook for rush quote requests. Leave blank to use Copy Quote
     * Summary + mailto: fallback. The STL binary is not posted; only the filename.
     */
    formEndpoint: "https://hooks.zapier.com/hooks/catch/4797279/9vQ7H6fyHnlg18vQ/",
  },

  printer: {
    manufacturer: "Bambu Lab",
    model: "P2S",
    combo: "P2S with AMS 2 Pro",
    technology: "FDM",
    enclosed: true,
    motion: "CoreXY",
    /** Build volume in millimetres: X, Y, Z. */
    buildVolumeMm: [256, 256, 256],
    buildVolumeLiters: 16.78,
    nozzle: {
      material: "Hardened steel",
      includedDiameterMm: 0.4,
      supportedDiametersMm: [0.2, 0.4, 0.6, 0.8],
      maxTempC: 300,
    },
    bed: {
      plate: "Flexible steel / Textured PEI",
      maxTempC: 110,
    },
    motionLimits: {
      maxToolheadSpeedMmS: 600,
      maxAccelerationMmS2: 20000,
      maxHotendFlowMm3S: 40,
    },
    extruder: {
      type: "PMSM servo direct drive",
      filamentDiameterMm: 1.75,
    },
    monitoring: {
      aiFailureDetection: true,
      camera: "1080p",
    },
    filtration: "Activated carbon VOC + particulate filtration",
    /**
     * P2S chamber is enclosed and passively heated by the bed/hotend.
     * It is not an actively heated chamber.
     */
    chamber: {
      activelyHeated: false,
      passiveMaxC: 50,
      note: "Passive sealed chamber up to ~50 °C (not an actively heated chamber).",
    },
    ams: {
      name: "AMS 2 Pro",
      slots: 4,
      activeDrying: true,
      note: "Standard 4-spool multi-color / multi-material printing with active filament drying.",
    },
    filaments: [
      "PLA",
      "PETG",
      "TPU",
      "ABS",
      "ASA",
      "PA",
      "PC",
      "PVA",
      "fiber-reinforced variants",
    ],
  },

  /**
   * Instant-quote materials. costPerKg is filament purchase cost in USD.
   * densityGPerCm3 is nominal solid density used only for weight estimates.
   */
  materials: [
    {
      id: "pla",
      name: "PLA",
      costPerKg: 22,
      densityGPerCm3: 1.24,
      notes: "Easy, dimensionally stable default for prototypes, fit-checks, and indoor parts.",
    },
    {
      id: "petg",
      name: "PETG",
      costPerKg: 24,
      densityGPerCm3: 1.27,
      notes: "Tougher than PLA, better outdoor and moisture resistance for clips, mounts, and covers.",
    },
    {
      id: "tpu",
      name: "TPU",
      costPerKg: 32,
      densityGPerCm3: 1.21,
      notes: "Flexible filament for gaskets, bumpers, feet, and living-hinge style parts.",
    },
    {
      id: "abs",
      name: "ABS",
      costPerKg: 23,
      densityGPerCm3: 1.04,
      notes: "Heat-tolerant utility plastic. Printed in the P2S passive enclosure (~50 °C), not a heated chamber.",
    },
    {
      id: "asa",
      name: "ASA",
      costPerKg: 28,
      densityGPerCm3: 1.07,
      notes: "UV-stable outdoor alternative to ABS. Same passive-chamber limitation as ABS.",
    },
  ],

  /**
   * Strength presets. effectiveFillFactor is the fraction of mesh volume treated
   * as solid plastic after walls, top/bottom shells, and infill. It is an
   * estimating assumption, not a slicer setting dump.
   */
  presets: [
    {
      id: "draft",
      name: "Draft / Light",
      effectiveFillFactor: 0.18,
      description: "Thin walls and light infill. Fastest, lowest material use. Best for visual checks.",
    },
    {
      id: "standard",
      name: "Standard",
      effectiveFillFactor: 0.28,
      description: "Typical walls, shells, and infill for everyday replacement parts and prototypes.",
    },
    {
      id: "strong",
      name: "Strong",
      effectiveFillFactor: 0.45,
      description: "Thicker shells and denser infill for clips, brackets, and parts that take load.",
    },
  ],

  defaultMaterialId: "pla",
  defaultPresetId: "standard",

  /** 150% markup on material cost → priceMultiplier 2.5 */
  markupPercent: 150,

  /**
   * Optional quote promo. Matching is case-insensitive after trim.
   * A match prices the job at estimated filament cost only (markup waived).
   */
  friendPricingCode: "AUSTIN",

  /**
   * 360° bust viewer. Replace images/head/frame-00.webp … frame-NN.webp
   * and update frameCount if the real render set uses a different length.
   * Filenames are zero-padded to 2 digits: frame-00.webp.
   */
  headViewer: {
    frameCount: 24,
    frameDir: "images/head",
    framePrefix: "frame-",
    frameExt: "webp",
    autoRotateMs: 140,
    dragPixelsPerFrame: 8,
  },

  quote: {
    maxFileBytes: 80 * 1024 * 1024,
    /** Treat overage smaller than this as a fit (floating-point / tessellation noise). */
    fitEpsilonMm: 0.05,
    /** Reject meshes whose absolute volume is below this (open, flat, or empty). */
    minVolumeMm3: 0.01,
    currency: "USD",
  },
};

export function getPriceMultiplier(config = CONFIG) {
  return 1 + config.markupPercent / 100;
}

export function getMaterialById(id, config = CONFIG) {
  return config.materials.find((material) => material.id === id) ?? null;
}

export function getPresetById(id, config = CONFIG) {
  return config.presets.find((preset) => preset.id === id) ?? null;
}

export function getBuildVolumeMm(config = CONFIG) {
  return config.printer.buildVolumeMm;
}

export function headFrameSrc(index, config = CONFIG) {
  const viewer = config.headViewer;
  const wrapped = ((index % viewer.frameCount) + viewer.frameCount) % viewer.frameCount;
  const pad = String(wrapped).padStart(2, "0");
  return `${viewer.frameDir}/${viewer.framePrefix}${pad}.${viewer.frameExt}`;
}
