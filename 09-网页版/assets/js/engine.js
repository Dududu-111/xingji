/* 行迹 · 排程引擎
 * 只做四件事：按片区归天、跨区插交通、算时间与钱、查四条底线。
 * 没有网络请求，没有"AI 猜你喜欢"；所有数字都能在界面上找到出处。
 */
window.XJ = window.XJ || {};

XJ.ENGINE = (function () {
  var D = XJ.DATA;
  var START = 8 * 60 + 30;      // 08:30 出发
  var GAP_AFTER_SPOT = 15;      // 点位之间走动的缓冲
  var GAP_AFTER_TRANSIT = 10;   // 下车到下一个点位的缓冲
  var STAY_COST = 55;           // 南澳过夜，单人
  var LAST_BUS_ARRIVE = 22 * 60 + 10;
  var AREA_TITLE = { nanao: '南澳', chaozhou: '潮州', shantou: '汕头' };

  function preset(id) { return D.PLACE[id]; }

  /* 星期几：0 = 周日 */
  var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function parseISO(iso) {
    var p = String(iso || '').split('-');
    if (p.length !== 3) return null;
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d.getTime()) ? null : d;
  }
  /* 没有出发日期时退回到项目里的两个示例日 */
  function dayStamp(baseISO, index, fallback) {
    var base = parseISO(baseISO);
    if (!base) {
      var f = fallback || D.DATES[Math.min(index, D.DATES.length - 1)];
      return { date: f.date, week: f.week, iso: f.iso };
    }
    var d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + index);
    return {
      date: (d.getMonth() + 1) + '/' + d.getDate(),
      week: WEEK[d.getDay()],
      iso: d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
    };
  }

  function fromMin(m) {
    m = Math.round(m);
    var h = Math.floor(m / 60), mm = m % 60;
    return (h < 10 ? '0' : '') + h + ':' + (mm < 10 ? '0' : '') + mm;
  }
  function toMin(t) {
    var p = String(t).split(':');
    return (+p[0]) * 60 + (+p[1]);
  }
  function dur(min) {
    if (min < 60) return min + ' 分钟';
    var h = Math.floor(min / 60), m = min % 60;
    return m ? h + ' 小时 ' + m + ' 分' : h + ' 小时';
  }
  function clampDur(n) { return Math.max(15, Math.min(600, Math.round(n || 60))); }
  function clampCost(n) { return Math.max(0, Math.min(3000, Math.round(n || 0))); }
  function money(n) {
    return '¥' + (Math.round(n * 100) / 100).toLocaleString('zh-CN');
  }

  /* 归天规则：南澳单独占第一天，潮州和汕头同一天；
   * 只挑了潮州或汕头时，照样是一天。 */
  function bucketOf(p) { return p.area === 'nanao' ? 0 : 1; }

  /* 交通表用的是片区中文名（南澳/潮州/汕头），排程里用的是片区 id（nanao/chaozhou/shantou），
     必须在这里换一次，否则每次查 LEGS 都会落空、整天没有一段交通。 */
  function nm(x) {
    if (x === D.DEPART) return D.DEPART;
    return D.AREA[x] ? D.AREA[x].name : x;
  }

  function schedule(picks, opts) {
    opts = opts || {};
    var resolve = opts.resolve || preset;
    var overrides = opts.overrides || {};
    var chosen = picks.map(function (id) { return resolve(id); }).filter(Boolean);
    if (!chosen.length) return null;

    // 分天：默认按片区（南澳→D1，其余→D2），但允许 overrides[id].day 显式指定
    var buckets = {};
    var maxDay = 0;
    chosen.forEach(function (p) {
      var ov = overrides[p.id] || {};
      var di = (ov.day != null && isFinite(ov.day)) ? Math.max(0, Math.min(6, +ov.day)) : bucketOf(p);
      (buckets[di] = buckets[di] || []).push(p);
      if (di > maxDay) maxDay = di;
    });
    var days = [];
    var carry = D.DEPART;
    var lastIdx = -1;
    for (var k = 0; k <= maxDay; k++) { if ((buckets[k] || []).length) lastIdx = k; }

    for (var di = 0; di <= maxDay; di++) {
      var arr = buckets[di] || [];
      if (!arr.length) continue;
      var dayNo = days.length;   // 页面上的第几天，与片区桶下标无关
      (function (arr, di, dayNo) {
      var now = START;
      var from = carry;
      var rows = [];
      var cost = 0;
      var walk = 0;
      var areas = [];
      var stamp = dayStamp(opts.date, dayNo, D.DATES[dayNo]);

      arr.forEach(function (p) {
        if (from !== p.area) {
          var leg = D.LEGS[nm(from) + '|' + nm(p.area)] || D.LEGS[nm(p.area) + '|' + nm(from)];
          var est = false;
          if (!leg) { leg = [45, 8, '跨区估算']; est = true; }
          rows.push({
            type: 'transit',
            t: fromMin(now),
            start: now,
            label: (from === D.DEPART ? '校门口 → ' : nm(from) + ' → ') + nm(p.area),
            from: from, to: p.area,
            dur: leg[0], cost: leg[1], note: leg[2], est: est
          });
          now += leg[0] + GAP_AFTER_TRANSIT;
          cost += leg[1];
          from = p.area;
        }
        var ov = overrides[p.id] || {};
        var stay = clampDur(ov.dur != null ? ov.dur : p.dur);
        var fee = clampCost(ov.cost != null ? ov.cost : p.cost);
        var wanted = toMin(ov.start) || 0;
        var late = false;
        if (wanted && wanted > now) {
          now = wanted;              // 你指定了「我几点到」，排程在这里等你
        } else if (wanted && wanted < now) {
          late = true;               // 指定时间早于自然到达时间，只能按现在的时间走
        }
        rows.push({
          type: 'spot',
          t: fromMin(now),
          start: now,
          id: p.id,
          name: p.name,
          area: p.area,
          tag: p.tag,
          dur: stay,
          cost: fee,
          indoor: p.indoor,
          img: p.img,
          note: p.note,
          evi: p.evi,
          cat: p.food ? 'food' : 'ticket',
          map: p.map,
          custom: !!p.custom,
          adjusted: (ov.dur != null || ov.cost != null || ov.start != null),
          late: late
        });
        now += stay;
        cost += fee;
        walk += Math.max(1, Math.round(stay * 0.05));
        if (areas.indexOf(p.area) < 0) areas.push(p.area);
        from = p.area;
        now += GAP_AFTER_SPOT;
      });

      // 当天最后一个点位结束的时刻
      var lastSpot = rows.filter(function (r) { return r.type === 'spot'; }).pop();
      var endMin = lastSpot ? lastSpot.start + lastSpot.dur : START;
      var stayHome = di === lastIdx;   // 只有最后一晚回家，中间每晚都算过夜

      if (stayHome) {
        var back = D.LEGS[nm(from) + '|校门口'] || D.LEGS['校门口|' + nm(from)];
        if (back) {
          rows.push({
            type: 'transit',
            t: fromMin(endMin + GAP_AFTER_SPOT),
            start: endMin + GAP_AFTER_SPOT,
            label: nm(from) + ' → 校门口',
            from: from, to: D.DEPART,
            dur: back[0], cost: back[1], note: back[2],
            back: true
          });
          cost += back[1];
          endMin = endMin + GAP_AFTER_SPOT + back[0];
        }
      } else {
        carry = from;
      }

      days.push({
        id: 'd' + (dayNo + 1),
        name: areas.map(function (a) { return AREA_TITLE[a] || a; }).join(' · '),
        date: stamp.date,
        week: stamp.week,
        iso: stamp.iso,
        stay: stayHome ? 0 : STAY_COST,
        rows: rows,
        walk: walk,
        endMin: endMin,
        cost: cost,
        areas: areas
      });
      })(arr, di, dayNo);
    }

    var areaIds = [];
    days.forEach(function (d) {
      d.areas.forEach(function (a) { if (areaIds.indexOf(a) < 0) areaIds.push(a); });
    });

    var people = opts.people || 2;
    var budget = opts.budget || 400;
    var per = 0;
    days.forEach(function (d) { per += d.cost + d.stay; });

    var titleAreas = areaIds.map(function (a) { return AREA_TITLE[a]; });
    var plan = {
      id: 'plan',
      title: (days.length === 1 ? '一日' : days.length === 2 ? '两日' : days.length + '日') + ' · ' + titleAreas.join(' · '),
      sub: days[0].date + ' ' + days[0].week +
        (days[1] ? ' 至 ' + days[1].date + ' ' + days[1].week : '') + ' · ' + people + ' 人',
      people: people,
      budget: budget,
      per: per,
      total: per * people,
      remain: budget - per,
      days: days,
      picks: picks.slice(),
      cover: chosen[0].img,
      areas: areaIds
    };
    plan.startISO = days[0].iso;
    plan.endISO = days[days.length - 1].iso;
    plan.checks = checks(plan);
    plan.blocks = blocks(plan);
    return plan;
  }

  function checks(plan) {
    var out = [];

    // 1 末班车：返程到底几点的车
    var lastBack = null;
    plan.days.forEach(function (d) {
      d.rows.forEach(function (r) {
        if (r.type === 'transit' && r.to === D.DEPART) lastBack = r;
      });
    });
    if (!lastBack) {
      out.push({ id: 'bus', ok: false, label: '末班车', detail: '没有返程段，需要自己补一段回校的车' });
    } else {
      var arrive = lastBack.start + lastBack.dur;
      var lastBusM = String(lastBack.note || '').match(/末班\s*(\d{1,2}):(\d{2})/);
      var lastBus = lastBusM ? (+lastBusM[1]) * 60 + (+lastBusM[2]) : null;
      var caught = lastBus == null || lastBack.start <= lastBus;
      out.push({
        id: 'bus', ok: arrive <= LAST_BUS_ARRIVE && caught, label: '末班车',
        detail: (lastBus == null ? '' : '末班 ' + fromMin(lastBus) + '，我们 ' + fromMin(lastBack.start) + ' 上车，') +
          fromMin(arrive) + ' 到校' + (caught ? '' : '（赶不上最后一班）')
      });
    }

    // 2 换乘：跨区段里高铁或公交的次数
    var legs = [];
    plan.days.forEach(function (d) {
      d.rows.forEach(function (r) { if (r.type === 'transit') legs.push(r); });
    });
    var transfers = legs.reduce(function (n, r) {
      return n + (/(高铁|换乘)/.test(r.note) ? 1 : 0);
    }, 0);
    out.push({
      id: 'transfer', ok: transfers <= 2, label: '换乘',
      detail: transfers + ' 次换乘，' + legs.length + ' 段车'
    });

    // 3 预算
    out.push({
      id: 'budget', ok: plan.per <= plan.budget, label: '预算',
      detail: '人均 ' + money(plan.per) + '，预算 ' + money(plan.budget) +
        (plan.per <= plan.budget ? '，还剩 ' + money(plan.budget - plan.per) : '，超了 ' + money(plan.per - plan.budget))
    });

    // 4 正餐：每天得有一顿能坐下的饭
    // 只挑一两个点的短天不必专门排一顿饭，不算不合格
    var missing = plan.days.filter(function (d) {
      var spots = d.rows.filter(function (r) { return r.type === 'spot'; });
      if (spots.length < 3) return false;
      return !spots.some(function (r) { return r.cat === 'food'; });
    });
    out.push({
      id: 'meal', ok: missing.length === 0, label: '正餐',
      detail: missing.length
        ? missing.map(function (d) { return 'D' + (plan.days.indexOf(d) + 1); }).join('、') + ' 没有一顿正餐'
        : '每天都有坐下吃的一顿'
    });

    // 5 收工时间：别排到没车
    var late = plan.days.filter(function (d) { return d.rows.length && d.endMin > 21 * 60 + 30; });
    out.push({
      id: 'clock', ok: late.length === 0, label: '收工',
      detail: late.length
        ? late.map(function (d) { return 'D' + (plan.days.indexOf(d) + 1) + ' 到 ' + fromMin(d.endMin); }).join('，') + '，晚于 21:30'
        : '每天都在 21:30 前收工'
    });

    // 6 你指定的到点时间是否排得下
    var fixed = [];
    plan.days.forEach(function (d) {
      d.rows.forEach(function (r) { if (r.type === 'spot' && r.late) fixed.push(r.name); });
    });
    if (fixed.length) {
      out.push({
        id: 'fixed', ok: false, label: '到点时间',
        detail: fixed.join('、') + ' 指定的时间早于路上能到的时间'
      });
    }

    return out;
  }

  function budgetLines(plan, dayId) {
    /* 传 dayId 时只算那一天（单日详情页要用当天口径，不能用整份行程的钱） */
    var lines = [
      { id: 'transit', name: '交通', hint: '公交、高铁、轮渡', value: 0 },
      { id: 'ticket', name: '门票', hint: '景点门票', value: 0 },
      { id: 'food', name: '吃饭', hint: '一顿正餐加小吃', value: 0 },
      { id: 'stay', name: '过夜', hint: '岛上一晚', value: 0 }
    ];
    var map = { transit: 0, ticket: 1, food: 2, stay: 3 };
    plan.days.forEach(function (d) {
      if (dayId && d.id !== dayId) return;
      d.rows.forEach(function (r) {
        if (r.type === 'transit') lines[0].value += r.cost;
        else if (r.type === 'spot') lines[r.cat === 'food' ? 2 : 1].value += r.cost;
      });
      lines[3].value += d.stay;
    });
    return lines.map(function (l) { return l; });
  }

  function blocks(plan) {
    var out = [];
    plan.days.forEach(function (d, di) {
      d.rows.forEach(function (r) {
        out.push({
          day: di + 1,
          type: r.type,
          label: r.type === 'transit' ? r.label : r.name,
          start: r.start,
          dur: r.dur,
          cost: r.type === 'spot' ? r.cost : r.cost
        });
      });
      if (d.stay) {
        out.push({ day: di + 1, type: 'stay', label: '岛上过夜', start: 21 * 60, dur: 0, cost: d.stay });
      }
    });
    return out;
  }

  function pins(plan) {
    var out = [];
    var seen = {};
    plan.days.forEach(function (d, di) {
      d.rows.forEach(function (r) {
        if (r.type === 'spot' && !seen[r.id]) {
          seen[r.id] = true;
          out.push({
            id: r.id, name: r.name, x: r.map[0], y: r.map[1],
            n: out.length + 1, day: di + 1
          });
        }
      });
    });
    return out;
  }

  /* 最紧的那一条限制，用于一句话总结 */
  function binding(plan) {
    var bus = plan.checks.filter(function (c) { return c.id === 'bus'; })[0];
    var lastBack = null;
    plan.days.forEach(function (d) {
      d.rows.forEach(function (r) {
        if (r.type === 'transit' && r.to === D.DEPART) lastBack = r;
      });
    });
    if (lastBack) {
      var arrive = lastBack.start + lastBack.dur;
      var margin = LAST_BUS_ARRIVE - arrive;
      return {
        text: margin >= 0
          ? '最后一班 ' + lastBack.note.split('，')[0] + '，' + fromMin(arrive) + ' 到校，还有 ' + margin + ' 分钟余量'
          : '最后一班赶不上，晚了 ' + Math.abs(margin) + ' 分钟',
        ok: margin >= 0,
        margin: margin
      };
    }
    return { text: '没有返程段', ok: false, margin: 0 };
  }

  function ics(plan) {
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    // RFC 5545：反斜杠、分号、逗号要转义，换行写成反斜杠加 n，长行还要折；否则一条地点名就能破坏结构
    var icsEsc = function (v) {
      return String(v == null ? '' : v)
        .replace(/[\\;,]/g, function (m) { return '\\' + m; })
        .replace(/\r?\n/g, '\\n');
    };
    var fold = function (line) {
      var out = '', n = 0;
      for (var i = 0; i < line.length; i++) {
        if (n >= 73) { out += '\r\n '; n = 0; }
        out += line.charAt(i); n += 1;
      }
      return out;
    };
    var lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//xingji//planner//ZH', 'CALSCALE:GREGORIAN',
      'X-WR-CALNAME:' + icsEsc(plan.title)
    ];
    plan.days.forEach(function (d) {
      var base = d.iso.replace(/-/g, '');
      d.rows.forEach(function (r) {
        var start = r.start;
        var end = start + r.dur;
        var s = base + 'T' + pad(Math.floor(start / 60) % 24) + pad(start % 60) + '00';
        var e = base + 'T' + pad(Math.floor(end / 60) % 24) + pad(end % 60) + '00';
        var title = r.type === 'transit' ? r.label : r.name;
        var desc = r.type === 'transit' ? r.note : (r.note || '');
        lines.push('BEGIN:VEVENT',
          'UID:' + d.id + '-' + start + '-' + encodeURIComponent(title) + '@xingji',
          'DTSTART;TZID=Asia/Shanghai:' + s,
          'DTEND;TZID=Asia/Shanghai:' + e,
          fold('SUMMARY:' + icsEsc(title)),
          fold('DESCRIPTION:' + icsEsc(desc)),
          'LOCATION:潮汕',
          'END:VEVENT');
      });
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  function textPlan(plan) {
    var out = [plan.title, plan.sub, ''];
    plan.days.forEach(function (d, i) {
      out.push('D' + (i + 1) + ' ' + d.name + ' · ' + d.date + ' ' + d.week);
      d.rows.forEach(function (r) {
        out.push('  ' + r.t + '  ' + (r.type === 'transit' ? r.label : r.name) +
          '  ' + r.dur + ' 分钟' + (r.cost ? '  ' + money(r.cost) : '  免费'));
      });
      out.push('');
    });
    out.push('人均 ' + money(plan.per) + ' · ' + plan.people + ' 人合计 ' + money(plan.total));
    out.push('末班车：' + binding(plan).text);
    return out.join('\n');
  }

  return {
    schedule: schedule, checks: checks, budgetLines: budgetLines,
    blocks: blocks, pins: pins, binding: binding, ics: ics, textPlan: textPlan,
    fromMin: fromMin, toMin: toMin, dur: dur, money: money,
    START: START, LAST_BUS_ARRIVE: LAST_BUS_ARRIVE, STAY_COST: STAY_COST
  };
})();
