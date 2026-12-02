/* Console text, one language at a time. English keeps the LCARS system names (`name`) with
   the plain printer part beside them (`fn`); Chinese says plainly what each thing is, so a
   Chinese `fn` that would repeat its `name` is not shown (see `same`). Only proper names
   (files, printers, filament brands) stay as they are. Merged into the app's i18n under `x`. */
const zh = {
  // shell
  nav_home: '主页', nav_control: '打印控制', nav_ams: 'AMS', nav_files: '文件', nav_settings: '设置',
  sec_home: '主页', sec_control: '打印机控制', sec_align: '运动控制', sec_ams: 'AMS 控制', sec_pattern: '编辑耗材',
  sec_files: '文件', sec_settings: '设置', sec_alerts: '告警记录',
  fn_home: '主页', fn_control: '打印机控制', fn_align: '运动控制', fn_ams: 'AMS 控制', fn_pattern: '编辑耗材',
  fn_files: '文件', fn_settings: '设置', fn_alerts: '告警',
  cond_none: '未连接', cond_green: '状态正常', cond_yellow: '需要注意', cond_red: '打印错误',
  auto_on: '自动 开', auto_idle: '自动 待机', auto_off: '自动 关',
  link_local: '局域网', link_cloud: '云端', no_link: '未连接打印机', link_down: '连接中断', link_retry: '{s} 秒后重试', link_auth: '访问码错误', link_mute: '打印机无响应', link_trying: '正在重连', link_auto: '自动',
  boot_title: '拓竹打印屏', boot_font: '加载字体', boot_link: '建立连接', boot_ready: '系统就绪', boot_build: '版本',
  rotate_hint: '请横置设备',

  // systems (console name / function)
  core: '喷嘴', core_fn: '喷嘴', injector: '挤出机', injector_fn: '挤出机',
  pad: '热床', pad_fn: '热床', feed: '送料', feed_fn: '送料',
  coolant: '风扇', coolant_fn: '风扇', chamber: '仓温', chamber_fn: '仓温',
  warp: '打印速度', warp_fn: '打印速度', illum: '照明', emitter: '运动控制', emitter_fn: '运动控制',
  stores: 'AMS', stores_fn: 'AMS',

  // home
  standing_by: '空闲', no_link_t: '未连接', unnamed: '未命名任务', layer: '层', t_minus: '剩余', eta: '完成于',
  suspend: '暂停', resume: '继续', abort: '中止', skip: '跳过对象', sk_title: '跳过对象', sk_count: '共 {n} 个 • 已跳过 {s}', sk_done: '已跳过', sk_pick: '待跳过', sk_go: '跳过 {n} 个', sk_body: '跳过以下对象，打印机不再打印它们，无法撤销：{names}', sk_sent: '已发送跳过命令', establish: '添加设备',
  abort_title: '停止打印', abort_body: '确定要停止当前打印任务吗？此操作不可撤销。',
  diag_title: '状态巡检', diag_done: '巡检完成', zoom_title: '熔融沉积成型', zoom_layer: '层高', zoom_line: '线宽', zoom_now: '当前层',
  ready_thermal: '喷嘴 {n}° · 热床 {b}°', ready_ams: 'AMS 已装料 {n} 槽 · 湿度 {h} 级', ready_link: '打印机在线 · 信号 {s}%', ready_chamber: '仓温 {c}°',
  st_off: '离线', st_standby: '待机', st_nominal: '正常', st_caution: '注意', st_alert: '警报',

  // engineering
  m_thermal: '热端 · 热床', m_fans: '风扇', m_speed: '速度', m_chamber: '仓温', m_align: '移动', m_light: '照明',
  extrude: '挤出 10mm', retract: '回抽 10mm', core_cold: '喷嘴低于 170°，不能挤出',
  target: '目标', max: '上限', keypad: '键盘', off: '关闭', on: '开启', shutdown: '关闭',
  core_set: '喷嘴温度', pad_set: '热床温度', energy: '加热',
  nozzle_ss: '不锈钢', nozzle_hs: '硬化钢',
  fan_part: '部件风扇', fan_aux: '辅助风扇', fan_chamber: '机箱风扇',
  fan_part_d: '工具头前方 · 冷却刚挤出的耗材', fan_aux_d: '左侧壁 · 大风量侧吹', fan_chamber_d: '后壁 · 排出舱内热气',
  speed_idle: '空闲时不能调速，只能预览', warp_silent: '静音', warp_standard: '标准', warp_sport: '运动', warp_ludicrous: '狂暴',
  m_cool: '层间冷却时间', m_bond: '层间粘合', m_overhang: '悬垂成型', qualitative: '定性示意，非测量值',
  flow_hot: '热', flow_cold: '冷', preview: '预览', simulated: '示意动画', live: '当前', speed_idle_s: '仅打印中可调', live_engaged: '已生效',
  light_on: '照明已开', light_off: '照明已关',

  // align
  xy_plane: 'XY 基准面', z_plane: 'Z 正视面', iso_view: '总览',
  home_axes: '回原点', bed_up: '热床上升', bed_down: '热床下降', step: '步长',
  printing_lock: '打印中，禁止移动', estimated: '位置为估算值（回原点后校准）',
  view_top: '俯视', view_front: '正视',

  // chamber
  ch_heater: '仓温加热器', ch_now: '当前仓温', ch_heating: '加热中', ch_idle: '未加热', ch_stopped: '已停机',
  ch_mode_auto: '自动', ch_mode_manual: '手动', ch_start_t: '开始加热', ch_stop_t: '停止加热',
  ch_run: '开始工作', ch_halt: '停止工作', ch_heat_on: '开始加热', ch_heat_off: '停止加热',
  ch_timer: '定时', ch_timer_start: '分钟后开始', ch_timer_stop: '分钟后停止', ch_timer_none: '无定时',
  ch_timer_set: '设定定时', ch_timer_cancel: '取消定时', ch_timer_left: '剩余',
  ch_plan: '温度预约', ch_plan_none: '无预约', ch_plan_add: '新增预约', ch_plan_daily: '每天', ch_plan_once: '一次',
  ch_plan_at: '时间', ch_plan_temp: '目标', ch_plan_del: '删除',
  ch_offline: '无信号', ch_unset: '未配置加热器', ch_cfg: '在 设置 → 仓温 中填写设备 MAC',
  ch_local_note: '定时由本屏执行，请保持本屏运行',
  ch_after_print: '本轮打印结束后停止', ch_after_done: '打印已结束 • 仓温加热已停止',
  ch_confirm_halt: '确定要停止加热器工作吗？', ch_confirm_run: '确定要让加热器开始工作吗？',
  ch_hyst_err: '停止温度必须高于开始温度',
  ch_link: '仓温加热器', ch_mac: '设备 MAC', ch_broker: '服务器', ch_sim: '模拟器', ch_cloud: '欣易云',
  ch_save: '保存并连接', unit_min: '分钟', ch_hhmm: '时分 HHMM', ch_time_bad: '时间无效', ch_mac_bad: 'MAC 格式应为 8C:8C:29:00:00:00', ch_none: '—',

  // stores
  silos: 'AMS 料槽', no_ams: '无 AMS', aux_feed: '外挂料盘', empty: '空', env: 'AMS 环境', moisture: '湿度', thermal: '温度',
  desiccation: '烘干', dry_left: '烘干剩余', manifold: '汇流 → 挤出机',
  load: '进料', unload: '退料', rfid: '重读 RFID', edit: '编辑耗材', empty_slot: '空槽位',
  dry: '烘干', dry_unsupported: '此 AMS 不支持烘干', store_cfg: 'AMS 选项',
  dry_start: '开始烘干', dry_stop: '停止烘干', dry_rotate: '烘干时旋转料盘', duration: '时长', close: '关闭',
  cfg_insert: '插入料盘时读取', cfg_power: '开机时读取', cfg_remain: '估算剩余量', cfg_auto: '断料自动续料',
  feeding: '正在进料', unloading: '正在退料', scanning: '正在扫描',

  // pattern
  pattern_locked: 'RFID 锁定，只读', manufacturer: '品牌', material: '耗材', color: '颜色', thermal_range: '温度范围',
  purge: '清除', commit: '保存', back: '返回', custom: '自定义', silo: '槽位',

  // library
  records: '打印文件', on_file: '个文件', tl_tab: '延时摄影', lib_files: '打印文件', tl_empty: '打印机上没有延时摄影', tl_on_printer: '在打印机上', tl_local: '已下载', tl_local_only: '已下载 • 打印机上已删除', tl_downloading: '下载中', tl_queued: '排队中', tl_recording: '录制中', tl_download: '下载', tl_cancel: '取消', tl_play: '播放', tl_pause: '暂停', tl_delete: '删除', tl_del_ask: '删除手机上 {name} 的这段录像？', tl_dl_fail: '下载失败', tl_full: '手机空间不足', tl_left: '剩余', tl_dur: '时长', tl_thumb_loading: '读取画面', tl_no_thumb: '没有画面', tl_bad_frame: '这一帧读不出来', tl_position: '播放位置', tl_prev: '上一帧', tl_next: '下一帧', tl_speed: '速度', tl_start: '开头', tl_end: '结尾', tl_frames: '帧', reindex: '刷新', lib_offline: '文件列表需要局域网连接',
  lib_empty: '打印机存储中没有可打印文件', accessing: '读取中', scanning_pattern: '读取预览',
  too_large: '文件较大 • 点按读取预览', no_preview: '无预览', fm_none: '没有对应耗材', fm_missing: '有耗材在 AMS 里找不到同类型的料，点它换一个槽位，或者关掉 AMS', preview_fail: '预览读取失败 • 点按重试', select_record: '选择一个文件', size: '大小', plate: '盘',
  use_ams: '使用 AMS', bed_level: '热床调平', commence: '开始打印', print_title: '开始打印',
  print_body: '将在打印机上开始打印 {name}。请确认热床上没有物体。', commenced: '已开始打印',
  dir_root: '根目录', dir_cache: '缓存',

  // operations
  o_vessel: '设备', o_comms: '连接', o_soft: '固件', o_diag: '校准', o_proto: '打印选项', o_kiosk: '待机与更新', o_iface: '界面', o_chamber: '仓温',
  if_display: '显示', if_standby: '待机', if_power: '电池', if_modes: '模式', b_chg: '充电中', b_nochg: '未充电', b_none: '读不到电池信息', k_chg: '充电保护', k_chg_min: '最低', k_chg_max: '最高',
  sim_mode: '模拟模式', sim_mode_d: '演示用：断开打印机，由页面模拟一台', sim_title: '模拟', sim_tab: '模拟 ▴', sim_fold: '收起', sim_wait: '启动中',
  sim_start: '开始打印', sim_fast: '十倍速', sim_pause: '暂停', sim_resume: '继续', sim_finish: '打印完成', sim_abort: '打印失败',
  sim_swap: '换料', sim_spike: '喷嘴超温', sim_warn: '警告', sim_runout: '断料报错', sim_clear: '清除报警', sim_exit: '退出模拟',
  sim_ask: '进入模拟模式后会断开打印机，界面上的操作只作用于模拟出来的打印机。退出后自动重新连接。',
  sim_ask_busy: '打印机正在打印。进入模拟模式后看不到这次打印的状态（打印本身不受影响），退出后自动重新连接。',
  sim_go: '进入模拟', sim_on: '模拟模式已开启', sim_left: '已退出模拟，正在重新连接打印机', link_demo: '未连接真实打印机',
  al_title: '显示对齐', al_all: '整体移动', al_all_s: '整体', al_go: '开始对齐', al_reset: '复位', al_save: '保存',
  al_saved: '对齐已保存', al_dropped: '对齐未保存', al_reset_ask: '把四边缩进和整体偏移恢复为默认值？',
  al_note: '给机盖留边：点亮的边界可以单独往里缩，中间的十字移动整个界面。数值是屏幕的实际像素。',
  al_e_t: '上边', al_e_r: '右边', al_e_b: '下边', al_e_l: '左边', al_s_t: '上', al_s_r: '右', al_s_b: '下', al_s_l: '左',
  al_d_up: '向上', al_d_down: '向下', al_d_left: '向左', al_d_right: '向右',
  al_step: '步长', al_step_d: '每按一次移动的实际像素', al_fine: '精细', al_std: '标准', al_coarse: '粗调',
  registry: '设备列表', register: '添加设备', edit_device: '编辑', status: '状态', channel: '通道', address: '地址',
  signal: '信号', storage: '存储卡', mounted: '已插入', unmounted: '未插入', relink: '重新连接', k_snap: '抓拍间隔', k_fxres: '特效', fx_low: '低', fx_mid: '中', fx_high: '高', fx_max: '最高', k_bright_auto: '自动亮度', k_bright: '亮度', k_camwait: '无画面时收起', night: '夜间', night_from: '夜间开始时间', night_to: '夜间结束时间', lk_lan: '局域网', lk_cloud: '云端', lk_auto: '自动', lan_media: '局域网图传', lm_on: '使用', lm_off: '不用', lk_need_ip: '先在编辑里填打印机的局域网地址',
  no_data: '无数据', cal_level: '热床调平', cal_res: '振动补偿', cal_motor: '电机降噪',
  cal_ready: '就绪', cal_busy: '打印机忙', cal_running: '进行中', cal_go: '开始校准',
  recovery: '丢步自动恢复', language: '语言', lang_auto: '跟随系统', build: '版本',
  k_dim: '闲置自动调暗', k_fx: '特效', k_fx_full: '完整', k_fx_low: '已降级（发热或卡顿）', k_batt: '电池', k_err: '页面错误',
  hc_core: '喷嘴', hc_pad: '热床', hc_bay: '仓温', hc_layer: '层', silhouette: '按缩略图轮廓估算',
  hide_bar: '横屏隐藏状态栏', land_lock: '强制横屏', awake: '保持亮屏', export: '导出设备信息', check_update: '检查更新',
  rev_available: '有新版本', sound: '提示音', sound_d: '按键、打印事件与警报的提示音，音量较低',
  linking: '正在连接', vessel_selected: '已切换设备',

  // camera, standby, maintenance
  cam_title: '打印仓摄像头', cam_live: '实时', cam_slow: '画面延迟', cam_link: '连接中', cam_retry: '{s} 秒后重连', cam_cloud_s: '仅局域网', cam_lamp: '灯', cam_m_live: '实时', cam_m_snap: '抓拍', cam_snap: '抓拍 • {s} 秒',
  cam_off: '已关闭', cam_none: '没有画面', cam_disabled: '摄像头已在设置中关闭', cam_cloud: '摄像头只能在局域网模式下查看',
  cam_nodev: '没有设备地址或访问码', cam_retrying: '连接断开，稍后自动重连', cam_wait: '等待第一帧画面',
  sb_wake: '轻触唤醒', sb_est: '位置为估算', sb_gcode: 'G-code', sb_line: '行',
  sb_gc_cloud: 'G-code 只能在局域网模式下读取', sb_gc_loading: '正在下载打印文件', sb_gc_indexing: '正在建立索引 {p}%',
  sb_gc_large: '打印文件太大，不显示 G-code', sb_gc_error: '读取打印文件失败', sb_gc_nolayer: '文件中没有找到当前层', sb_gc_wait: '等待打印文件',
  k_cam: '首页显示摄像头', k_cam_d: '局域网模式下首页显示打印仓画面，否则显示三维模型',
  k_standby: '待机画面', k_standby_d: '3 分钟无操作后显示待机画面并调低亮度',
  k_sleep: '空闲时熄屏', k_sleep_d: '没有打印任务时待机画面改为熄屏，开始打印或报警时自动亮屏',
  k_upd: '网页更新', k_upd_src: '更新来源', k_upd_none: '未设置', k_upd_check: '立即检查', k_upd_set: '设置来源',
  k_upd_build: '当前版本', k_upd_pending: '有新版本，空闲时自动刷新', k_upd_bundled: '安装包内置',

  // alerts
  alert_none: '没有告警', alert_loading: '读取告警库', alert_scan: '扫码查看处理方法', alert_nosel: '未选择记录',
  alert_ack: '知道了', alert_log: '告警记录', red_alert: '警告', condition_red: '打印出错',

  // keypad / confirm / common
  range: '范围', del: '删除', set: '设定', cancel: '取消', confirm: '确认', done: '已执行', failed: '失败：{message}',
  sent: '已发送', u_hr: '时', u_min: '分',
  feed_swap: '换料', feed_unload: '退料', feed_load: '进料', feed_swapping: '换料中', ch_watch: '敏感耗材', gc_idle: '没有打印任务',
  cf_ctl: '控制', cf_zoom: '缩放', cf_mode: '模式', cf_back: '返回', cf_in: '放大', cf_out: '缩小',
}

type Messages = typeof zh

const en: Messages = {
  nav_home: 'REPLICATION', nav_control: 'ENGINEERING', nav_ams: 'MATTER STORES', nav_files: 'LIBRARY', nav_settings: 'OPERATIONS',
  sec_home: 'REPLICATION BAY', sec_control: 'ENGINEERING', sec_align: 'EMITTER ALIGNMENT', sec_ams: 'MATTER STORES', sec_pattern: 'PATTERN BUFFER',
  sec_files: 'LIBRARY COMPUTER', sec_settings: 'OPERATIONS', sec_alerts: 'ALERT LOG',
  fn_home: 'HOME', fn_control: 'PRINTER CONTROL', fn_align: 'MOTION', fn_ams: 'AMS CONTROL', fn_pattern: 'EDIT FILAMENT',
  fn_files: 'FILES', fn_settings: 'SETTINGS', fn_alerts: 'ALERTS',
  cond_none: 'NO LINK', cond_green: 'CONDITION GREEN', cond_yellow: 'CONDITION YELLOW', cond_red: 'CONDITION RED',
  auto_on: 'AUTO • ON', auto_idle: 'AUTO • IDLE', auto_off: 'AUTO • OFF',
  link_local: 'LOCAL NET', link_cloud: 'SUBSPACE LINK', no_link: 'NO PRINTER LINKED', link_down: 'LINK LOST', link_retry: 'RETRY {s}S', link_auth: 'ACCESS DENIED', link_mute: 'NO REPLY', link_trying: 'RELINKING', link_auto: 'AUTO',
  boot_title: 'LCARS • REPLICATOR CONTROL', boot_font: 'LOADING TYPEFACE', boot_link: 'ESTABLISHING LINK', boot_ready: 'SYSTEMS READY', boot_build: 'BUILD',
  rotate_hint: 'TURN DEVICE SIDEWAYS',

  core: 'WARP CORE', core_fn: 'NOZZLE', injector: 'MATTER INJECTOR', injector_fn: 'EXTRUDER',
  pad: 'REPLICATION PAD', pad_fn: 'HEATBED', feed: 'MATTER FEED', feed_fn: 'FILAMENT',
  coolant: 'COOLANT', coolant_fn: 'FANS', chamber: 'BAY ATMOSPHERE', chamber_fn: 'CHAMBER',
  warp: 'WARP FACTOR', warp_fn: 'PRINT SPEED', illum: 'ILLUMINATION', emitter: 'EMITTER ALIGNMENT', emitter_fn: 'MOTION',
  stores: 'MATTER STORES', stores_fn: 'AMS',

  standing_by: 'STANDING BY', no_link_t: 'NO LINK', unnamed: 'UNNAMED PATTERN', layer: 'STRATUM', t_minus: 'T-MINUS', eta: 'ETA',
  suspend: 'SUSPEND', resume: 'RESUME', abort: 'ABORT', skip: 'SKIP OBJECT', sk_title: 'SKIP OBJECTS', sk_count: '{n} ON PLATE • {s} SKIPPED', sk_done: 'SKIPPED', sk_pick: 'TO SKIP', sk_go: 'SKIP {n}', sk_body: 'THE PRINTER STOPS PRINTING THESE. THIS CANNOT BE UNDONE: {names}', sk_sent: 'SKIP ORDER SENT', establish: 'ESTABLISH LINK',
  abort_title: 'ABORT REPLICATION', abort_body: 'STOP THE CURRENT PRINT? THIS CANNOT BE UNDONE.',
  diag_title: 'LEVEL 3 DIAGNOSTIC', diag_done: 'DIAGNOSTIC COMPLETE', zoom_title: 'FUSED DEPOSITION', zoom_layer: 'LAYER', zoom_line: 'LINE', zoom_now: 'STRATUM',
  ready_thermal: 'THERMAL ENVELOPE • CORE {n}° • PAD {b}°', ready_ams: 'MATTER STORES • {n} SILOS CHARGED • MOISTURE LEVEL {h}', ready_link: 'LINK NOMINAL • SIGNAL {s}%', ready_chamber: 'BAY ATMOSPHERE • {c}°',
  st_off: 'OFF', st_standby: 'STANDBY', st_nominal: 'NOMINAL', st_caution: 'CAUTION', st_alert: 'ALERT',

  m_thermal: 'CORE • PAD', m_fans: 'COOLANT', m_speed: 'WARP', m_chamber: 'ATMOSPHERE', m_align: 'ALIGN', m_light: 'LIGHT',
  extrude: 'INJECT 10MM', retract: 'WITHDRAW 10MM', core_cold: 'CORE BELOW 170° • INJECTION LOCKED',
  target: 'TARGET', max: 'MAX', keypad: 'KEYPAD', off: 'OFF', on: 'ON', shutdown: 'SHUTDOWN',
  core_set: 'CORE TEMPERATURE', pad_set: 'PAD TEMPERATURE', energy: 'CORE POWER',
  nozzle_ss: 'STAINLESS', nozzle_hs: 'HARDENED',
  fan_part: 'PART COOLANT', fan_aux: 'AUX COOLANT', fan_chamber: 'BAY VENT',
  fan_part_d: 'TOOLHEAD FRONT • QUENCHES FRESH MATTER', fan_aux_d: 'LEFT BULKHEAD • HIGH-FLOW CROSSWIND', fan_chamber_d: 'AFT BULKHEAD • EXHAUSTS BAY HEAT',
  speed_idle: 'WARP CHANGES NEED AN ACTIVE PRINT • PREVIEW ONLY', warp_silent: 'SILENT', warp_standard: 'STANDARD', warp_sport: 'SPORT', warp_ludicrous: 'LUDICROUS',
  m_cool: 'INTERLAYER COOLING', m_bond: 'LAYER BOND', m_overhang: 'OVERHANG FORM', qualitative: 'QUALITATIVE • NOT MEASURED',
  flow_hot: 'HOT', flow_cold: 'COLD', preview: 'PREVIEW', simulated: 'SIMULATION', live: 'LIVE', speed_idle_s: 'ACTIVE PRINT ONLY', live_engaged: 'ENGAGED',
  light_on: 'ILLUMINATION ON', light_off: 'ILLUMINATION OFF',

  xy_plane: 'XY DATUM PLANE', z_plane: 'Z ELEVATION', iso_view: 'OVERVIEW',
  home_axes: 'ORIGIN', bed_up: 'PAD UP', bed_down: 'PAD DOWN', step: 'STEP',
  printing_lock: 'REPLICATION IN PROGRESS • MOTION LOCKED', estimated: 'POSITION ESTIMATED • HOME TO CALIBRATE',
  view_top: 'TOP', view_front: 'FRONT',

  ch_heater: 'BAY HEATER', ch_now: 'BAY TEMPERATURE', ch_heating: 'HEATING', ch_idle: 'IDLE', ch_stopped: 'HALTED',
  ch_mode_auto: 'AUTO', ch_mode_manual: 'MANUAL', ch_start_t: 'HEAT BELOW', ch_stop_t: 'STOP AT',
  ch_run: 'BRING ONLINE', ch_halt: 'TAKE OFFLINE', ch_heat_on: 'HEAT ON', ch_heat_off: 'HEAT OFF',
  ch_timer: 'TIMER', ch_timer_start: 'MIN • THEN START', ch_timer_stop: 'MIN • THEN STOP', ch_timer_none: 'NO TIMER',
  ch_timer_set: 'SET TIMER', ch_timer_cancel: 'CANCEL TIMER', ch_timer_left: 'LEFT',
  ch_plan: 'TEMPERATURE SCHEDULE', ch_plan_none: 'NO SCHEDULE', ch_plan_add: 'ADD ENTRY', ch_plan_daily: 'DAILY', ch_plan_once: 'ONCE',
  ch_plan_at: 'AT', ch_plan_temp: 'TARGET', ch_plan_del: 'DELETE',
  ch_offline: 'NO SIGNAL', ch_unset: 'NO HEATER LINKED', ch_cfg: 'SET THE DEVICE MAC IN OPERATIONS → ATMOSPHERE',
  ch_local_note: 'TIMERS RUN ON THIS SCREEN • KEEP IT ON',
  ch_after_print: 'STOP WHEN THIS PRINT ENDS', ch_after_done: 'PRINT ENDED • BAY HEAT STOPPED',
  ch_confirm_halt: 'TAKE THE BAY HEATER OFFLINE?', ch_confirm_run: 'BRING THE BAY HEATER ONLINE?',
  ch_hyst_err: 'STOP TEMPERATURE MUST BE ABOVE START',
  ch_link: 'BAY HEATER', ch_mac: 'DEVICE MAC', ch_broker: 'SERVER', ch_sim: 'SIMULATOR', ch_cloud: 'SINILINK',
  ch_save: 'SAVE AND LINK', unit_min: 'MIN', ch_hhmm: 'HHMM', ch_time_bad: 'INVALID TIME', ch_mac_bad: 'MAC FORMAT: 8C:8C:29:00:00:00', ch_none: '—',

  silos: 'MATTER SILOS', no_ams: 'NO AMS', aux_feed: 'AUX FEED', empty: 'EMPTY', env: 'ENVIRONMENT', moisture: 'MOISTURE', thermal: 'THERMAL',
  desiccation: 'DESICCATION', dry_left: 'REMAINING', manifold: 'MANIFOLD → INJECTOR',
  load: 'INJECT', unload: 'WITHDRAW', rfid: 'SCAN SIGNATURE', edit: 'PATTERN', empty_slot: 'EMPTY SILO',
  dry: 'DESICCATION', dry_unsupported: 'NO DESICCATOR', store_cfg: 'STORE CONFIG',
  dry_start: 'COMMENCE', dry_stop: 'TERMINATE CYCLE', dry_rotate: 'ROTATE SILOS', duration: 'DURATION', close: 'CLOSE',
  cfg_insert: 'SCAN ON INSERTION', cfg_power: 'SCAN ON POWER-UP', cfg_remain: 'RESERVE ESTIMATION', cfg_auto: 'AUTO RESUPPLY',
  feeding: 'INJECTING', unloading: 'WITHDRAWING', scanning: 'SIGNATURE SCAN',

  pattern_locked: 'SIGNATURE LOCKED • RFID', manufacturer: 'SOURCE', material: 'PATTERN', color: 'SPECTRUM', thermal_range: 'THERMAL RANGE',
  purge: 'PURGE', commit: 'COMMIT', back: 'STORES', custom: 'CUSTOM', silo: 'SILO',

  records: 'PATTERN RECORDS', on_file: 'ON FILE', tl_tab: 'TIMELAPSE', lib_files: 'PATTERNS', tl_empty: 'NO TIMELAPSE ON FILE', tl_on_printer: 'ON PRINTER', tl_local: 'STORED', tl_local_only: 'STORED • GONE FROM PRINTER', tl_downloading: 'RETRIEVING', tl_queued: 'QUEUED', tl_recording: 'RECORDING', tl_download: 'RETRIEVE', tl_cancel: 'CANCEL', tl_play: 'PLAY', tl_pause: 'HOLD', tl_delete: 'PURGE', tl_del_ask: 'PURGE THE {name} RECORDING FROM THIS UNIT?', tl_dl_fail: 'RETRIEVAL FAILED', tl_full: 'STORAGE FULL', tl_left: 'ETA', tl_dur: 'RUN', tl_thumb_loading: 'READING IMAGE', tl_no_thumb: 'NO IMAGE', tl_bad_frame: 'FRAME UNREADABLE', tl_position: 'POSITION', tl_prev: 'PREVIOUS FRAME', tl_next: 'NEXT FRAME', tl_speed: 'RATE', tl_start: 'START', tl_end: 'END', tl_frames: 'FRAMES', reindex: 'RE-INDEX', lib_offline: 'LIBRARY ACCESS NEEDS A LOCAL NET LINK',
  lib_empty: 'NO PATTERNS ON FILE', accessing: 'ACCESSING LIBRARY', scanning_pattern: 'SCANNING PATTERN',
  too_large: 'LARGE PATTERN • TAP TO SCAN', no_preview: 'NO PREVIEW', fm_none: 'NO MATCH', fm_missing: 'A FILAMENT HAS NO MATCHING TRAY: TAP IT TO PICK ONE, OR TURN AMS OFF', preview_fail: 'SCAN FAILED • TAP TO RETRY', select_record: 'SELECT A RECORD', size: 'SIZE', plate: 'PLATE',
  use_ams: 'AMS FEED', bed_level: 'PAD SURVEY', commence: 'COMMENCE REPLICATION', print_title: 'COMMENCE REPLICATION',
  print_body: 'START PRINTING {name}? MAKE SURE THE PAD IS CLEAR.', commenced: 'REPLICATION COMMENCED',
  dir_root: 'ROOT', dir_cache: 'CACHE',

  o_vessel: 'VESSEL', o_comms: 'COMMS', o_soft: 'SOFTWARE', o_diag: 'DIAGNOSTIC', o_proto: 'PROTOCOLS', o_kiosk: 'STANDBY', o_iface: 'INTERFACE', o_chamber: 'ATMOSPHERE',
  if_display: 'DISPLAY', if_standby: 'STANDBY', if_power: 'POWER', if_modes: 'MODES', b_chg: 'CHARGING', b_nochg: 'ON CELL', b_none: 'NO CELL DATA', k_chg: 'CHARGE GUARD', k_chg_min: 'MIN', k_chg_max: 'MAX',
  sim_mode: 'SIMULATION', sim_mode_d: 'DEMO • PRINTER UNLINKED, ONE SIMULATED IN ITS PLACE', sim_title: 'SIMULATION', sim_tab: 'SIM ▴', sim_fold: 'FOLD', sim_wait: 'STARTING',
  sim_start: 'START JOB', sim_fast: 'TIME ×10', sim_pause: 'PAUSE', sim_resume: 'RESUME', sim_finish: 'COMPLETE', sim_abort: 'FAIL',
  sim_swap: 'AMS SWAP', sim_spike: 'TEMP SPIKE', sim_warn: 'CAUTION', sim_runout: 'RUNOUT FAULT', sim_clear: 'CLEAR FAULTS', sim_exit: 'END SIMULATION',
  sim_ask: 'The printer is unlinked while the simulation runs; every control acts on the simulated printer only. Leaving it links the printer again.',
  sim_ask_busy: 'The printer is printing. While the simulation runs this job is not shown (the job itself goes on). Leaving it links the printer again.',
  sim_go: 'SIMULATE', sim_on: 'SIMULATION RUNNING', sim_left: 'SIMULATION ENDED • RELINKING', link_demo: 'NO PRINTER LINKED',
  al_title: 'DISPLAY ALIGNMENT', al_all: 'WHOLE CONSOLE', al_all_s: 'ALL', al_go: 'ALIGN DISPLAY', al_reset: 'RESET', al_save: 'SAVE',
  al_saved: 'ALIGNMENT SAVED', al_dropped: 'ALIGNMENT DISCARDED', al_reset_ask: 'Set the edge insets and the offset back to their defaults?',
  al_note: 'For a bezel: each lit edge can be pulled in, the cross moves the whole console. Values are real screen pixels.',
  al_e_t: 'TOP EDGE', al_e_r: 'RIGHT EDGE', al_e_b: 'BOTTOM EDGE', al_e_l: 'LEFT EDGE', al_s_t: 'T', al_s_r: 'R', al_s_b: 'B', al_s_l: 'L',
  al_d_up: 'UP', al_d_down: 'DOWN', al_d_left: 'LEFT', al_d_right: 'RIGHT',
  al_step: 'STEP', al_step_d: 'REAL PIXELS PER PRESS', al_fine: 'FINE', al_std: 'STANDARD', al_coarse: 'COARSE',
  registry: 'VESSEL REGISTRY', register: 'REGISTER VESSEL', edit_device: 'EDIT', status: 'STATUS', channel: 'CHANNEL', address: 'ADDRESS',
  signal: 'SIGNAL', storage: 'DATA STORE', mounted: 'MOUNTED', unmounted: 'NOT MOUNTED', relink: 'RE-ESTABLISH LINK', k_snap: 'SNAP INTERVAL', k_fxres: 'EFFECTS', fx_low: 'LOW', fx_mid: 'MID', fx_high: 'HIGH', fx_max: 'MAX', k_bright_auto: 'AUTO BRIGHTNESS', k_bright: 'BRIGHTNESS', k_camwait: 'FOLD WITHOUT PICTURE', night: 'NIGHT', night_from: 'NIGHT STARTS', night_to: 'NIGHT ENDS', lk_lan: 'LAN', lk_cloud: 'CLOUD', lk_auto: 'AUTO', lan_media: 'LAN MEDIA', lm_on: 'ON', lm_off: 'OFF', lk_need_ip: 'SET THE PRINTER LAN ADDRESS IN EDIT FIRST',
  no_data: 'NO DATA', cal_level: 'PAD SURVEY', cal_res: 'RESONANCE SWEEP', cal_motor: 'MOTOR NOISE',
  cal_ready: 'READY', cal_busy: 'BAY OCCUPIED', cal_running: 'IN PROGRESS', cal_go: 'COMMENCE DIAGNOSTIC',
  recovery: 'STEP-LOSS RECOVERY', language: 'LANGUAGE', lang_auto: 'SYSTEM', build: 'BUILD',
  k_dim: 'IDLE DIMMING', k_fx: 'EFFECTS', k_fx_full: 'FULL', k_fx_low: 'REDUCED • HEAT OR LOAD', k_batt: 'CELL', k_err: 'FAULTS',
  hc_core: 'CORE', hc_pad: 'PAD', hc_bay: 'BAY', hc_layer: 'STRATUM', silhouette: 'SILHOUETTE EST.',
  hide_bar: 'STATUS BAR SUPPRESSION', land_lock: 'LANDSCAPE LOCK', awake: 'DISPLAY PERSISTENCE', export: 'EXPORT TELEMETRY', check_update: 'CHECK REVISION',
  rev_available: 'REVISION AVAILABLE', sound: 'AUDIO', sound_d: 'CONSOLE TONES FOR PRESSES, PRINT EVENTS AND ALERTS',
  linking: 'LINKING', vessel_selected: 'VESSEL SELECTED',

  cam_title: 'CHAMBER VISUAL', cam_live: 'LIVE', cam_slow: 'DELAYED', cam_link: 'LINKING', cam_retry: 'RETRY {s}S', cam_cloud_s: 'LAN ONLY', cam_lamp: 'LAMP', cam_m_live: 'LIVE', cam_m_snap: 'SNAP', cam_snap: 'SNAP • {s}S',
  cam_off: 'OFFLINE', cam_none: 'NO VISUAL', cam_disabled: 'Camera switched off in Operations', cam_cloud: 'The camera is only reachable in LAN mode',
  cam_nodev: 'No printer address or access code', cam_retrying: 'Link lost, retrying', cam_wait: 'Waiting for the first frame',
  sb_wake: 'TOUCH TO WAKE', sb_est: 'POSITION ESTIMATED', sb_gcode: 'G-CODE', sb_line: 'LINE',
  sb_gc_cloud: 'G-code is only readable in LAN mode', sb_gc_loading: 'Fetching the job file', sb_gc_indexing: 'Indexing {p}%',
  sb_gc_large: 'Job file too large to show', sb_gc_error: 'Could not read the job file', sb_gc_nolayer: 'Current layer not found in the file', sb_gc_wait: 'Waiting for the job file',
  k_cam: 'CAMERA ON HOME', k_cam_d: 'IN LAN MODE THE HOME PAGE SHOWS THE CHAMBER; OTHERWISE THE HOLOGRAM',
  k_standby: 'STANDBY SCREEN', k_standby_d: 'AFTER 3 MINUTES UNTOUCHED: STANDBY SCREEN, LOW BACKLIGHT',
  k_sleep: 'SLEEP WHEN IDLE', k_sleep_d: 'WITH NO JOB THE SCREEN TURNS OFF; A JOB OR AN ALERT WAKES IT',
  k_upd: 'CONSOLE UPDATES', k_upd_src: 'SOURCE', k_upd_none: 'NOT SET', k_upd_check: 'CHECK NOW', k_upd_set: 'SET SOURCE',
  k_upd_build: 'BUILD', k_upd_pending: 'NEW BUILD • RELOADS WHEN IDLE', k_upd_bundled: 'BUNDLED',

  alert_none: 'NO ALERT CONDITIONS', alert_loading: 'LOADING DATABASE', alert_scan: 'SCAN FOR THE FIX', alert_nosel: 'NO RECORD SELECTED',
  alert_ack: 'ACKNOWLEDGE', alert_log: 'ALERT LOG', red_alert: 'ALERT', condition_red: 'CONDITION: RED',

  range: 'RANGE', del: 'DEL', set: 'SET', cancel: 'CANCEL', confirm: 'CONFIRM', done: 'DONE', failed: 'FAILED: {message}',
  sent: 'SENT', u_hr: 'H', u_min: 'M',
  feed_swap: 'SWAP', feed_unload: 'UNLOADING', feed_load: 'LOADING', feed_swapping: 'CHANGING', ch_watch: 'WARM MATERIAL', gc_idle: 'NO JOB RUNNING',
  cf_ctl: 'CONTROL', cf_zoom: 'ZOOM', cf_mode: 'MODE', cf_back: 'BACK', cf_in: 'ZOOM IN', cf_out: 'ZOOM OUT',
}

export const lcarsMessages = { zh: { x: zh }, en: { x: en } }

/* Chinese names already say what the part is; its `fn` caption would only repeat it. */
export const same = (a: string, b: string) => a.trim() === b.trim()
