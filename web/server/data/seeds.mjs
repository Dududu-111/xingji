/**
 * 起步用的真实地点库：坐标取自 OpenStreetMap（Photon 查询结果），
 * 时长/票价来自项目组 2025-11 的实地核算；只作为「没有高德 Key」时的候选池，
 * 有 Key 时会用高德 POI 检索补足，不会局限在这 15 个里。
 *
 * 字段：id / name / area / city / lon,lat / tag / dur(分钟) / cost(元) / indoor
 *      / food / hours:[开门分钟, 关门分钟] / why / source
 */

const OSM = 'https://www.openstreetmap.org/';

export const SEEDS = [
  // ——— 南澳 ———
  { id: 'qingao', name: '青澳湾', area: '南澳', city: '汕头', lon: 117.1092, lat: 23.4442,
    tag: '海滩', dur: 120, cost: 0, indoor: false, food: false, hours: [0, 1440],
    why: '粤东少见的细沙滩，上午背光不刺眼', source: OSM },
  { id: 'beigui', name: '北回归线广场', area: '南澳', city: '汕头', lon: 117.1107, lat: 23.4461,
    tag: '地标', dur: 40, cost: 0, indoor: false, food: false, hours: [0, 1440],
    why: '北回归线标志塔，树荫多、人比沙滩少一半', source: OSM },
  { id: 'zongbing', name: '总兵府', area: '南澳', city: '汕头', lon: 117.0210, lat: 23.4535,
    tag: '老宅', dur: 60, cost: 12, indoor: true, food: false, hours: [510, 1020],
    why: '潮汕海防的老衙门，正午躲太阳', source: OSM },
  { id: 'houzhai', name: '后宅镇海鲜粥', area: '南澳', city: '汕头', lon: 116.9990, lat: 23.4195,
    tag: '正餐', dur: 60, cost: 45, indoor: true, food: true, hours: [660, 810],
    why: '一人一锅，本地人排到门口，13:30 后厨房收档', source: OSM },
  { id: 'huanghua', name: '黄花山森林公园', area: '南澳', city: '汕头', lon: 116.9600, lat: 23.4090,
    tag: '山', dur: 90, cost: 0, indoor: false, food: false, hours: [480, 1020],
    why: '岛上最高点，能俯瞰整个海湾，风大', source: OSM },
  { id: 'nanao-bridge', name: '南澳大桥', area: '南澳', city: '汕头', lon: 116.7790, lat: 23.4310,
    tag: '路上', dur: 15, cost: 0, indoor: false, food: false, hours: [0, 1440],
    why: '跨海 11 公里，靠左窗看整片海', source: OSM },

  // ——— 潮州 ———
  { id: 'guangji', name: '广济桥', area: '潮州', city: '潮州', lon: 116.6491, lat: 23.6655,
    tag: '古桥', dur: 90, cost: 20, indoor: false, food: false, hours: [540, 1050],
    why: '十八梭船十点整点合桥，去早了只能看浮桥', source: OSM },
  { id: 'paifang', name: '牌坊街', area: '潮州', city: '潮州', lon: 116.6510, lat: 23.6610,
    tag: '老街', dur: 90, cost: 0, indoor: false, food: false, hours: [0, 1440],
    why: '一条街串起桥、祠、湖，边走边吃', source: OSM },
  { id: 'xihu', name: '西湖公园', area: '潮州', city: '潮州', lon: 116.6350, lat: 23.6680,
    tag: '园林', dur: 60, cost: 0, indoor: false, food: false, hours: [360, 1320],
    why: '本地人早茶后散步的地方，树荫连着湖', source: OSM },
  { id: 'hanwengong', name: '韩文公祠', area: '潮州', city: '潮州', lon: 116.6600, lat: 23.6650,
    tag: '祠堂', dur: 60, cost: 0, indoor: true, food: false, hours: [510, 1020],
    why: '韩愈贬潮八个月的旧事，登高看江', source: OSM },
  { id: 'niurou', name: '老柯牛肉火锅', area: '潮州', city: '潮州', lon: 116.6480, lat: 23.6620,
    tag: '正餐', dur: 70, cost: 42, indoor: true, food: true, hours: [660, 840],
    why: '现切吊龙，下午两点后基本收档', source: OSM },

  // ——— 汕头 ———
  { id: 'xiaogongyuan', name: '小公园骑楼', area: '汕头', city: '汕头', lon: 116.6792, lat: 23.3601,
    tag: '骑楼', dur: 90, cost: 0, indoor: false, food: false, hours: [0, 1440],
    why: '骑楼围着中山纪念亭一圈，四点半的斜光最好看', source: OSM },
  { id: 'kaibu', name: '开埠文化陈列馆', area: '汕头', city: '汕头', lon: 116.6780, lat: 23.3590,
    tag: '展馆', dur: 60, cost: 0, indoor: true, food: false, hours: [540, 1020],
    why: '一栋楼讲完汕头开埠，馆内恒温', source: OSM },
  { id: 'ferry', name: '广场轮渡', area: '汕头', city: '汕头', lon: 116.6890, lat: 23.3520,
    tag: '轮渡', dur: 40, cost: 2, indoor: false, food: false, hours: [360, 1320],
    why: '两块钱过海，日落后最值', source: OSM },
  { id: 'queshi', name: '礐石风景区', area: '汕头', city: '汕头', lon: 116.6650, lat: 23.3400,
    tag: '山', dur: 90, cost: 0, indoor: false, food: false, hours: [360, 1140],
    why: '爬到飘然亭看内海湾，汗是要出的', source: OSM },
  { id: 'laomagong', name: '老妈宫粽球', area: '汕头', city: '汕头', lon: 116.6820, lat: 23.3560,
    tag: '小吃', dur: 40, cost: 25, indoor: true, food: true, hours: [540, 900],
    why: '双拼粽球，老城里的老铺', source: OSM },
  { id: 'yuyun', name: '云澳渔港大排档', area: '南澳', city: '汕头', lon: 117.0330, lat: 23.4060,
    tag: '正餐', dur: 70, cost: 60, indoor: false, food: true, hours: [600, 840],
    why: '渔港边现捞现做，风大但便宜', source: OSM },
  { id: 'hurongquan', name: '胡荣泉', area: '潮州', city: '潮州', lon: 116.6508, lat: 23.6608,
    tag: '小吃', dur: 40, cost: 18, indoor: true, food: true, hours: [540, 900],
    why: '鸭母捻和春卷，百年老铺', source: OSM },
  { id: 'abadi', name: '阿八弟牛肉店', area: '潮州', city: '潮州', lon: 116.6460, lat: 23.6590,
    tag: '正餐', dur: 60, cost: 45, indoor: true, food: true, hours: [660, 840],
    why: '手打牛肉丸，饭点要等位', source: OSM },
  { id: 'fuyuan', name: '富苑饮食', area: '汕头', city: '汕头', lon: 116.7005, lat: 23.3612,
    tag: '正餐', dur: 70, cost: 70, indoor: true, food: true, hours: [630, 900],
    why: '打冷配白粥，本地人聚会的排面', source: OSM },
  { id: 'st-market', name: '福合埕牛肉粿条', area: '汕头', city: '汕头', lon: 116.6900, lat: 23.3630,
    tag: '正餐', dur: 50, cost: 30, indoor: true, food: true, hours: [600, 1020],
    why: '本地人排队的那家，粿条比火锅便宜', source: OSM },
];

/** 城市中心坐标（用于把候选圈进合理半径） */
export const CITIES = {
  汕头: { lon: 116.681, lat: 23.354, center: '汕头市' },
  南澳: { lon: 117.000, lat: 23.420, center: '南澳县' },
  潮州: { lon: 116.650, lat: 23.664, center: '潮州市' },
  广州: { lon: 113.264, lat: 23.129, center: '广州市' },
  深圳: { lon: 114.057, lat: 22.543, center: '深圳市' },
  厦门: { lon: 118.089, lat: 24.479, center: '厦门市' },
  北京: { lon: 116.407, lat: 39.904, center: '北京市' },
  上海: { lon: 121.474, lat: 31.230, center: '上海市' },
  杭州: { lon: 120.155, lat: 30.274, center: '杭州市' },
  成都: { lon: 104.066, lat: 30.572, center: '成都市' },
  西安: { lon: 108.940, lat: 34.341, center: '西安市' },
  泉州: { lon: 118.676, lat: 24.874, center: '泉州市' },
};

export const DEPART = { name: '校门口', lon: 116.6291, lat: 23.4163 };
