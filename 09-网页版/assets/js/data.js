/* 行迹 · 数据层
 * 15 个地点 / 3 个片区 / 10 段交通。金额与时长来自项目组 2025-11 的实地核算，
 * 不是实时数据；页面里凡是涉及"实时"的地方都会明说没有接。
 */
window.XJ = window.XJ || {};

XJ.DATA = (function () {
  var IMG = {
    qingAoBay: 'assets/img/qing-ao-bay.jpg',
    nanAoBridge: 'assets/img/nan-ao-bridge.jpg',
    zongbingFu: 'assets/img/zongbing-fu.jpg',
    nanAoCoast: 'assets/img/nan-ao-coast.jpg',
    guangjiBridge: 'assets/img/guangji-bridge.jpg',
    paifangStreet: 'assets/img/paifang-street.jpg',
    chaozhouWest: 'assets/img/chaozhou-west.jpg',
    chaozhouNight: 'assets/img/chaozhou-night.jpg',
    hanWengong: 'assets/img/han-wengong.jpg',
    xiaogongyuan: 'assets/img/xiaogongyuan.jpg',
    kaibuMuseum: 'assets/img/kaibu-museum.jpg',
    ferry: 'assets/img/shantou-ferry.jpg',
    queshi: 'assets/img/queshi.jpg',
    shantouStreet: 'assets/img/shantou-street.jpg',
    zongqiu: 'assets/img/zongqiu.jpg'
  };

  var DEPART = '校门口';

  var AREAS = [
    {
      id: 'nanao', name: '南澳', title: '南澳环岛',
      desc: '过桥就是岛，环线三十公里，海滩和山都在路边。一天只够走东北半边。',
      best: '08:30 出发，16:00 前回桥头',
      img: IMG.qingAoBay,
      mapLabel: [0.30, 0.26]
    },
    {
      id: 'chaozhou', name: '潮州', title: '潮州古城',
      desc: '一条牌坊街串起桥、祠、湖。走路就能逛完，但要赶对合桥的时间。',
      best: '09:00 到广济桥，十点等合桥',
      img: IMG.guangjiBridge,
      mapLabel: [0.55, 0.20]
    },
    {
      id: 'shantou', name: '汕头', title: '汕头老城',
      desc: '骑楼、轮渡、礐石山，半天能走一圈。老街的斜光在下午四点半。',
      best: '15:30 进小公园，日落前坐轮渡',
      img: IMG.xiaogongyuan,
      mapLabel: [0.82, 0.52]
    }
  ];

  /* dur 分钟 / cost 单人元 / indoor 是否室内 / map 示意图坐标 0..1 */
  var PLACES = [
    { id: 'qingao', name: '青澳湾', area: 'nanao', tag: '海滩', dur: 120, cost: 0, indoor: false, img: IMG.qingAoBay, map: [0.27, 0.42],
      note: '粤东少见的细沙滩，上午背光不刺眼',
      evi: ['沙滩免费，停车 10 元', '往东走 400 米有观景台'] },
    { id: 'bridge', name: '南澳大桥', area: 'nanao', tag: '路上', dur: 40, cost: 0, indoor: false, img: IMG.nanAoBridge, map: [0.13, 0.60],
      note: '跨海十一公里，靠左窗看整片海',
      evi: ['不设观景台，在车上拍', '过桥费含在 161 路票价里'] },
    { id: 'zongbing', name: '总兵府', area: 'nanao', tag: '老宅', dur: 60, cost: 12, indoor: true, img: IMG.zongbingFu, map: [0.31, 0.29],
      note: '潮汕海防的老衙门，正午躲太阳',
      evi: ['门票 ¥12，学生证半价', '周一闭馆，周末照常'] },
    { id: 'beigui', name: '北回归线广场', area: 'nanao', tag: '地标', dur: 40, cost: 0, indoor: false, img: IMG.nanAoCoast, map: [0.35, 0.51],
      note: '标志塔加树荫，人比沙滩少一半',
      evi: ['免费', '和青澳湾是同一片沙滩的东头'] },
    { id: 'haixian', name: '后宅 · 海鲜粥', area: 'nanao', tag: '正餐', dur: 60, cost: 45, indoor: true, img: IMG.shantouStreet, map: [0.22, 0.47], food: true,
      note: '一人一锅，本地人排到门口',
      evi: ['人均 ¥45', '13:30 后厨房收档'] },
    { id: 'guangji', name: '广济桥', area: 'chaozhou', tag: '古桥', dur: 90, cost: 20, indoor: false, img: IMG.guangjiBridge, map: [0.53, 0.35],
      note: '十八梭船十点合桥，早去不用挤',
      evi: ['门票 ¥20，桥上不能折返', '十点整梭船合拢'] },
    { id: 'paifang', name: '牌坊街', area: 'chaozhou', tag: '老街', dur: 90, cost: 0, indoor: false, img: IMG.paifangStreet, map: [0.59, 0.29],
      note: '一路二十二座牌坊，逛到中段就够',
      evi: ['主街免费', '中午日头直，带帽子'] },
    { id: 'xihu', name: '西湖公园', area: 'chaozhou', tag: '园林', dur: 60, cost: 0, indoor: false, img: IMG.chaozhouWest, map: [0.50, 0.22],
      note: '湖心亭看涵碧楼，树荫最多',
      evi: ['免费，园内可借伞', '下午西晒，走北岸'] },
    { id: 'hanwengong', name: '韩文公祠', area: 'chaozhou', tag: '祠堂', dur: 60, cost: 0, indoor: true, img: IMG.hanWengong, map: [0.61, 0.43],
      note: '爬五十一级台阶，回看韩江和对岸',
      evi: ['免费，凭身份证进', '周一闭馆'] },
    { id: 'niurou', name: '老柯牛肉火锅', area: 'chaozhou', tag: '正餐', dur: 70, cost: 42, indoor: true, img: IMG.shantouStreet, map: [0.55, 0.33], food: true,
      note: '吊龙三秒捞起，午市不排号',
      evi: ['人均 ¥42', '12:40 前到不用等'] },
    { id: 'xiaogongyuan', name: '小公园骑楼', area: 'shantou', tag: '骑楼', dur: 90, cost: 0, indoor: false, img: IMG.xiaogongyuan, map: [0.79, 0.58],
      note: '放射状的老街，下午光最好看',
      evi: ['免费', '中山纪念亭在正中'] },
    { id: 'kaibu', name: '开埠文化馆', area: 'shantou', tag: '展馆', dur: 60, cost: 0, indoor: true, img: IMG.kaibuMuseum, map: [0.86, 0.50],
      note: '一栋楼讲完汕头开埠，免费',
      evi: ['免费，周一闭馆', '二楼有一整面老照片'] },
    { id: 'ferry', name: '广场轮渡', area: 'shantou', tag: '轮渡', dur: 40, cost: 2, indoor: false, img: IMG.ferry, map: [0.74, 0.67],
      note: '一块钱过海，甲板上看礐石',
      evi: ['单程 ¥1，刷码进', '末班 21:30'] },
    { id: 'queshi', name: '礐石风景区', area: 'shantou', tag: '山', dur: 90, cost: 0, indoor: false, img: IMG.queshi, map: [0.90, 0.71],
      note: '坐索道上山看海湾，走下来四十分钟',
      evi: ['进山免费，索道 ¥35', '山上风大，带件外套'] },
    { id: 'zongqiu', name: '老妈宫粽球', area: 'shantou', tag: '小吃', dur: 40, cost: 25, indoor: true, img: IMG.zongqiu, map: [0.83, 0.64],
      note: '咸甜双拼一只，本地人当正餐',
      evi: ['人均 ¥25', '下午三点后要排队'] }
  ];

  /* [时长分钟, 单人车费, 说明] */
  var LEGS = {
    '校门口|南澳': [95, 21, '161 路 · 8:40 前不堵'],
    '校门口|汕头': [45, 6, '17 路 · 从校门走 5 分钟'],
    '校门口|潮州': [100, 34, '高铁加公交，共 100 分钟'],
    '南澳|汕头': [95, 21, '161 路回市区'],
    '南澳|潮州': [150, 49, '南澳 → 汕头 → 高铁'],
    '汕头|潮州': [55, 28, '高铁 6 趟/小时，随到随走'],
    '潮州|汕头': [55, 28, '高铁 6 趟/小时，随到随走'],
    '汕头|校门口': [45, 6, '17 路 · 末班 22:10'],
    '潮州|校门口': [100, 34, '高铁加 17 路'],
    '南澳|校门口': [95, 21, '末班 20:40，21:40 到校']
  };

  var DATES = [
    { date: '11/22', week: '周六', iso: '2025-11-22' },
    { date: '11/23', week: '周日', iso: '2025-11-23' },
    { date: '11/24', week: '周一', iso: '2025-11-24' }
  ];

  var EVENTS = [
    {
      time: '10:42',
      kind: '替换',
      target: 'D1 · 北回归线广场 → 后宅海鲜粥',
      why: '十一点后广场没有遮阴，海鲜粥 13:30 收档，只能中午去。',
      delta: '+¥45 · 步行少 1.2 公里',
      tone: 'swap'
    },
    {
      time: '11:05',
      kind: '提前',
      target: 'D2 · 广济桥 10:30 → 09:00',
      why: '十八梭船十点整合桥，晚到只能隔水看。提前一班车就够。',
      delta: '车次 07:22 → 06:50 · 人均不变',
      tone: 'shift'
    },
    {
      time: '11:20',
      kind: '改线',
      target: 'D2 · 下午换成两个室内点位',
      why: '当天下午预报中雨。总兵府和开埠文化馆都在室内，走路都在十分钟内。',
      delta: '人均 +¥12 · 总时长 -20 分钟',
      tone: 'reroute'
    }
  ];

  var PLACE = {};
  PLACES.forEach(function (p) { PLACE[p.id] = p; });
  var AREA = {};
  AREAS.forEach(function (a) { AREA[a.id] = a; });

  return {
    IMG: IMG, DEPART: DEPART, AREAS: AREAS, AREA: AREA,
    PLACES: PLACES, PLACE: PLACE, LEGS: LEGS, DATES: DATES, EVENTS: EVENTS
  };
})();
