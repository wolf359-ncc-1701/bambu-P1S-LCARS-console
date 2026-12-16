import type { CutawayId } from '../cutawayTelemetry'

export type Dialect = 'en' | 'zh-Hans' | 'zh-Hant'
const words = {
  title: ['SYSTEMS', '系统剖面', '系統剖面'],
  open: ['SECTION', '剖面', '剖面'],
  telemetry: ['TELEMETRY', '遥测', '遙測'],
  read: ['READ ONLY', '只读', '唯讀'],
  pose: ['FIXED POSE', '固定视角', '固定視角'],
  demo: ['SIMULATION', '模拟数据', '模擬資料'],
  scenarios: ['SCENARIOS', '模拟场景', '模擬場景'],
  reset: ['RESET', '复位', '復位'],
  offline: ['OFFLINE', '离线', '離線'],
  missing: ['NO DATA', '无数据', '無資料'],
  stale: ['STALE', '已过期', '已過期'],
  unlinked: ['NOT LINKED', '未接入', '未接入'],
  level: ['LEVEL', '档位', '檔位'],
  target: ['TARGET', '目标', '目標'],
  external: ['EXTERNAL', '外接', '外接'],
  status: ['SOURCE', '来源', '來源'],
  printer: ['PRINTER', '打印机', '印表機'],
  off: ['UNAVAILABLE', '不可用', '不可用'],
  standby: ['IDLE', '待机', '待機'],
  nominal: ['NOMINAL', '正常', '正常'],
  caution: ['CHECK', '注意', '注意'],
  alert: ['ALERT', '告警', '告警'],
  back: ['RETURN', '返回', '返回'],
  glass: ['GLASS', '玻璃', '玻璃'],
  optics: ['LIGHT', '光效', '光效'],
  depth: ['FOCUS', '移焦', '移焦'],
  panel: ['CONTROLS', '工程面板', '工程面板'],
  enlarge: ['DETAIL', '放大', '放大'],
  collapse: ['OVERVIEW', '全图', '全圖'],
  section: ['SECTION', '局部剖面', '局部剖面'],
  schematic: ['SCHEMATIC', '结构示意', '結構示意'],
  part: ['PART COOLING', '部件风扇', '部件風扇'],
  aux: ['AUXILIARY', '辅助风扇', '輔助風扇'],
  bed: ['HEATBED', '热床', '熱床'],
  nozzle: ['NOZZLE', '喷嘴', '噴嘴'],
  exhaust: ['EXHAUST', '排气风扇', '排氣風扇'],
  chamber: ['CHAMBER', '仓温', '倉溫'],
  inlet: ['INTAKE', '进风口', '進風口'],
  duct: ['AIR DUCT', '风道', '風道'],
  exit: ['PART AIRFLOW', '部件冷却', '部件冷卻'],
  slot: ['OUTLET SLOT', '出风口', '出風口'],
  stream: ['CROSS FLOW', '横向送风', '橫向送風'],
  wheel: ['IMPELLER', '叶轮', '葉輪'],
  pei: ['BUILD PLATE', '打印板', '列印板'],
  heater: ['HEATER', '加热层', '加熱層'],
  seat: ['BED MOUNT', '热床支承', '熱床支承'],
  fins: ['HEAT SINK', '散热片', '散熱片'],
  block: ['HEATER BLOCK', '加热块', '加熱塊'],
  tip: ['NOZZLE TIP', '喷嘴尖端', '噴嘴尖端'],
  carbon: ['CARBON FILTER', '活性炭滤芯', '活性碳濾芯'],
  axial: ['AXIAL FAN', '轴流风扇', '軸流風扇'],
  grille: ['REAR GRILLE', '背板格栅', '背板格柵'],
  air: ['AIR VOLUME', '仓内空气', '倉內空氣'],
  rear: ['EXHAUST', '排气', '排氣'],
} as const

export type Term = keyof typeof words
export const captions: Record<CutawayId, [Term, Term, Term]> = {
  part: ['inlet', 'duct', 'exit'],
  aux: ['slot', 'stream', 'wheel'],
  bed: ['pei', 'heater', 'seat'],
  nozzle: ['fins', 'block', 'tip'],
  exhaust: ['carbon', 'axial', 'grille'],
  chamber: ['air', 'rear', 'bed'],
}

export const language = (lang: string): Dialect => lang === 'en' ? 'en' : lang === 'zh-Hant' ? lang : 'zh-Hans'
export const translate = (lang: Dialect) => {
  const index = lang === 'en' ? 0 : lang === 'zh-Hant' ? 2 : 1
  return (key: Term) => words[key][index]
}
export type Translator = ReturnType<typeof translate>
