/** 场景单位为米。匹配现有的 1.5 mL 与 15 mL 容器，
 * 而非把两者都放进过去过大的通用孔位。 */
export const microRack = { tubeRadius: 0.0058, tubeHeight: 0.045, holeRadius: 0.0065, bottomY: 0.0055, plateY: 0.041, plateThickness: 0.008 }
export const largeRack = { tubeRadius: 0.008, tubeHeight: 0.110, holeRadius: 0.0086, bottomY: 0.006, plateY: 0.048, plateThickness: 0.008 }
