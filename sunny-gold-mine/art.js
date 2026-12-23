/* Original, low-resolution pixel art. All drawing stays on the 512 × 288 grid. */
(function (root) {
  "use strict";
  const W = 512, H = 288;
  const { seededRandom, hookPoint, WORLD } = root.GoldEngine;

  function rect(ctx, color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  // Scan conversion keeps diagonals crisp even when the canvas is enlarged.
  function polygon(ctx, color, points) {
    let min = Infinity, max = -Infinity;
    for (const p of points) { min = Math.min(min, p[1]); max = Math.max(max, p[1]); }
    ctx.fillStyle = color;
    for (let y = Math.floor(min); y < Math.ceil(max); y++) {
      const cross = [];
      const scan = y + 0.5;
      for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        if ((a[1] <= scan && b[1] > scan) || (b[1] <= scan && a[1] > scan)) {
          cross.push(a[0] + (scan - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
        }
      }
      cross.sort(function (a, b) { return a - b; });
      for (let i = 0; i + 1 < cross.length; i += 2) {
        const start = Math.ceil(cross[i] - 0.5), end = Math.ceil(cross[i + 1] - 0.5);
        if (end > start) ctx.fillRect(start, y, end - start, 1);
      }
    }
  }

  function line(ctx, color, x0, y0, x1, y1, size) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let error = dx + dy;
    ctx.fillStyle = color;
    while (true) {
      ctx.fillRect(x0, y0, size || 1, size || 1);
      if (x0 === x1 && y0 === y1) break;
      const twice = 2 * error;
      if (twice >= dy) { error += dy; x0 += sx; }
      if (twice <= dx) { error += dx; y0 += sy; }
    }
  }

  function ellipse(ctx, color, cx, cy, rx, ry) {
    ctx.fillStyle = color;
    for (let y = -Math.floor(ry); y <= Math.floor(ry); y++) {
      const span = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
      ctx.fillRect(Math.round(cx) - span, Math.round(cy) + y, span * 2 + 1, 1);
    }
  }

  function shifted(points, x, y, sx, sy) {
    return points.map(function (p) { return [x + p[0] * sx, y + p[1] * sy]; });
  }

  function layerCanvas(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    return [canvas, ctx];
  }

  function drawSky(ctx) {
    const stops = [[89,184,232],[131,210,238],[180,231,235],[209,237,223]];
    for (let y=0; y<128; y+=2) {
      const position=Math.min(2.999,y/42), index=Math.floor(position), f=position-index;
      const rgb=stops[index].map(function (c,i) { return Math.round(c+(stops[index+1][i]-c)*f); });
      rect(ctx,"#"+rgb.map(function(c){return c.toString(16).padStart(2,"0");}).join(""),0,y,W,2);
    }
    // Broad, quiet atmospheric streaks.
    for (const [x, y, width] of [[6, 17, 25], [145, 15, 38], [300, 39, 22], [345, 11, 28], [468, 27, 31], [15, 70, 38], [232, 53, 27]]) {
      rect(ctx, "#a2def0", x, y, width, 1);
      rect(ctx, "#a2def0", x + 4, y + 2, Math.max(3, width - 12), 1);
    }
    for (const [x,y,s] of [[148,54,3],[157,57,2],[352,48,3]]) {
      line(ctx,"#528faa",x-s,y-2,x,y);
      line(ctx,"#528faa",x,y,x+s,y-2);
    }
    const sunX = 421, sunY = 33;
    ellipse(ctx, "#8fd2e8", sunX, sunY, 25, 25);
    ellipse(ctx, "#a9deea", sunX, sunY, 22, 22);
    for (let a = 0; a < 12; a++) {
      const angle = a * Math.PI / 6;
      const x = sunX + Math.cos(angle) * 27, y = sunY + Math.sin(angle) * 27;
      rect(ctx, "#ffe39a", x - 1, y - 1, 3, 3);
    }
    ellipse(ctx, "#e9a94a", sunX, sunY, 19, 19);
    ellipse(ctx, "#ffcf5c", sunX, sunY - 1, 17, 17);
    ellipse(ctx, "#ffe289", sunX - 3, sunY - 4, 12, 11);
    rect(ctx, "#fff0b0", sunX - 10, sunY - 10, 7, 2);
    rect(ctx, "#fff0b0", sunX - 12, sunY - 8, 3, 4);
  }

  function cloudSprite(scale, variant) {
    const [canvas, ctx] = layerCanvas(Math.ceil(100 * scale), Math.ceil(43 * scale));
    const transform = function (points) { return shifted(points, 0, 0, scale, scale); };
    const top = variant % 2 === 0
      ? [[0,28],[5,28],[5,23],[12,23],[12,18],[19,18],[19,15],[26,15],[26,10],[32,10],[32,5],[39,5],[39,2],[49,2],[49,0],[56,0],[56,3],[63,3],[63,7],[67,7],[67,13],[73,13],[73,11],[81,11],[81,14],[86,14],[86,19],[92,19],[92,23],[97,23],[97,26],[100,26]]
      : [[0,28],[5,28],[5,23],[11,23],[11,19],[18,19],[18,15],[27,15],[27,11],[33,11],[33,8],[41,8],[41,10],[48,10],[48,6],[54,6],[54,3],[64,3],[64,6],[71,6],[71,11],[76,11],[76,16],[82,16],[82,20],[91,20],[91,24],[98,24],[98,27],[100,27]];
    polygon(ctx,"#86bdd5",transform(top.concat([[100,33],[94,33],[94,36],[81,36],[81,40],[22,40],[22,37],[8,37],[8,34],[0,34]])));
    polygon(ctx,"#bfdfeb",transform(top.map(function(p){return [p[0]*.96+2,p[1]*.88+2];}).concat([[98,31],[91,31],[91,34],[78,34],[78,37],[25,37],[25,34],[10,34],[10,31],[2,31]])));
    polygon(ctx,"#f2faf6",transform(top.map(function(p){return [p[0]*.90+5,p[1]*.82+3];}).concat([[94,27],[83,27],[83,30],[67,30],[67,28],[50,28],[50,31],[28,31],[28,28],[12,28],[12,26],[5,26]])));
    polygon(ctx,"#ffffff",transform([[22,20],[28,20],[28,15],[34,15],[34,11],[41,11],[41,7],[49,7],[49,5],[55,5],[55,8],[61,8],[61,12],[55,12],[55,15],[43,15],[43,18],[34,18],[34,22],[22,22]]));
    polygon(ctx,"#e0f1ef",transform([[62,21],[70,21],[70,17],[76,15],[81,17],[84,20],[80,22],[72,22],[72,24],[62,24]]));
    rect(ctx,"#e3f2ef",49*scale,33*scale,26*scale,2*scale);
    return canvas;
  }

  function pine(ctx, x, base, height) {
    const w = height * 0.42;
    rect(ctx, "#64543b", x - 1, base - 4, 3, 5);
    polygon(ctx, "#326c58", [[x,base-height],[x-w*.55,base-height*.63],[x-w*.32,base-height*.63],[x-w*.85,base-height*.34],[x-w*.52,base-height*.34],[x-w,base-3],[x+w,base-3],[x+w*.52,base-height*.34],[x+w*.85,base-height*.34],[x+w*.32,base-height*.63],[x+w*.55,base-height*.63]]);
    polygon(ctx, "#4a9065", [[x,base-height+2],[x-w*.45,base-height*.62],[x-1,base-height*.62],[x-w*.72,base-height*.32],[x-1,base-height*.32],[x-w*.84,base-5],[x+1,base-5],[x+2,base-height*.45]]);
    line(ctx, "#6ba773", x, base-height+4, x-w*.29, base-height*.68);
  }

  function drawLandscape(ctx) {
    // Distant snow peaks and their shaded faces.
    polygon(ctx,"#70adbe",[[0,102],[0,98],[20,88],[31,89],[51,78],[62,81],[84,61],[91,65],[103,67],[116,82],[126,86],[138,99],[154,87],[161,90],[177,79],[188,82],[205,73],[214,79],[230,97],[247,94],[259,98],[274,84],[282,83],[305,58],[318,65],[332,76],[346,82],[366,98],[385,90],[399,91],[415,72],[425,77],[438,80],[455,95],[466,85],[480,80],[493,87],[512,80],[512,122],[0,122]]);
    polygon(ctx,"#5396ac",[[84,61],[91,65],[103,67],[116,82],[126,86],[138,99],[154,87],[161,90],[177,79],[167,100],[151,112],[92,114],[73,98]]);
    polygon(ctx,"#599ab0",[[205,73],[214,79],[230,97],[247,94],[259,98],[274,84],[282,83],[305,58],[318,65],[332,76],[346,82],[366,98],[378,112],[254,119],[213,110]]);
    polygon(ctx,"#5698ac",[[415,72],[425,77],[438,80],[455,95],[466,85],[480,80],[493,87],[512,80],[512,120],[415,116]]);
    polygon(ctx,"#e4f1e9",[[51,78],[62,81],[84,61],[91,65],[103,67],[116,82],[107,79],[100,80],[94,75],[89,76],[84,71],[77,79],[72,77],[63,84]]);
    polygon(ctx,"#b9d9da",[[84,61],[91,65],[103,67],[116,82],[107,79],[100,80],[94,75],[89,76],[84,71],[79,76]]);
    polygon(ctx,"#cfe5e0",[[177,79],[188,82],[205,73],[214,79],[224,90],[212,83],[205,79],[199,84],[193,84],[188,86]]);
    polygon(ctx,"#e5f1e6",[[282,83],[305,58],[318,65],[332,76],[338,81],[326,77],[321,80],[314,71],[308,73],[304,68],[298,76],[293,75]]);
    polygon(ctx,"#b9d8d4",[[305,58],[318,65],[332,76],[338,81],[326,77],[321,80],[314,71],[308,73],[304,68]]);
    polygon(ctx,"#e0eee5",[[399,91],[415,72],[425,77],[438,80],[445,87],[433,84],[425,83],[417,79],[412,85],[408,84]]);
    polygon(ctx,"#c5dedb",[[466,85],[480,80],[493,87],[485,86],[477,86],[471,90]]);
    for (const [x, y, xx, yy] of [[80,79,67,97],[102,84,115,100],[200,86,190,99],[299,78,289,100],[323,83,342,102],[414,88,404,102],[478,91,489,99]]) {
      line(ctx, "#80b6c3", x, y, xx, yy);
    }
    // Rolling green foothills.
    polygon(ctx, "#438e83", [[0,99],[17,95],[35,96],[55,102],[76,97],[95,96],[114,101],[132,98],[151,101],[171,96],[191,98],[208,103],[230,99],[251,102],[270,97],[293,99],[311,94],[329,94],[351,101],[374,97],[395,99],[419,94],[440,96],[463,100],[482,95],[512,97],[512,123],[0,123]]);
    polygon(ctx, "#60a77b", [[0,106],[22,101],[42,104],[60,110],[83,104],[108,103],[129,108],[152,104],[174,106],[194,111],[220,105],[241,107],[260,104],[282,108],[303,103],[328,103],[352,108],[378,104],[403,108],[428,101],[451,104],[472,108],[493,104],[512,106],[512,124],[0,124]]);
    polygon(ctx, "#81b977", [[0,113],[25,109],[49,112],[68,115],[91,110],[115,110],[141,115],[161,111],[187,114],[211,111],[238,113],[261,110],[286,112],[311,108],[337,111],[364,115],[389,110],[411,111],[434,108],[461,112],[487,110],[512,112],[512,124],[0,124]]);
    for (const [x, y, h] of [[12,113,14],[23,112,19],[42,113,12],[94,111,17],[105,111,12],[145,114,19],[155,114,12],[188,113,15],[203,114,10],[301,110,16],[313,110,22],[331,112,12],[365,114,17],[375,114,12],[452,113,17],[466,113,22],[485,114,14],[500,114,18]]) pine(ctx, x, y, h);
    drawGround(ctx);
  }

  function drawGround(ctx) {
    rect(ctx, "#5b3932", 0, 122, W, H - 122);
    const strata = [
      [128, 3, "#84513d", 0.8], [151, 7, "#754638", 1.5],
      [177, 8, "#674039", 2.1], [204, 7, "#75453a", 2.8],
      [232, 8, "#643d38", 3.6], [256, 8, "#54363a", 4.2]
    ];
    for (const [base, amplitude, color, phase] of strata) {
      const edge = [];
      for (let x = 0; x <= W; x += 4) {
        const y = base + Math.round(Math.sin(x * .029 + phase) * amplitude + Math.sin(x * .073 + phase) * 2);
        edge.push([x, y]);
      }
      polygon(ctx, color, edge.concat([[W,H],[0,H]]));
      if (base > 130) {
        for (let i = 1; i < edge.length; i++) {
          if ((i + base) % 13 < 9) line(ctx, base < 200 ? "#96604a" : "#815246", edge[i-1][0], edge[i-1][1], edge[i][0], edge[i][1]);
        }
      }
    }
    const random = seededRandom(9090);
    const flecks = ["#9a6549", "#684037", "#ad7452", "#593832", "#87523e", "#77493b"];
    for (let i = 0; i < 890; i++) {
      const x = Math.floor(random() * W), y = 133 + Math.floor(random() * 155);
      const width = random() > .84 ? 4 : random() > .46 ? 2 : 1;
      rect(ctx, flecks[Math.floor(random() * flecks.length)], x, y, width, 1);
      if (width === 4 && random() > .5) rect(ctx, "#593a34", x + 1, y + 1, 2, 1);
    }
    // Small mineral seams and roots sit behind the collectible objects.
    for (const [x, y] of [[22,169],[111,150],[184,194],[295,224],[406,160],[465,223],[55,270],[135,266],[350,193],[252,277]]) {
      line(ctx, "#a06545", x, y, x+7, y-3);
      line(ctx, "#a06545", x+7, y-3, x+13, y-2);
      line(ctx, "#956044", x+4, y+3, x+11, y);
      rect(ctx, "#b27b52", x+6, y-3, 3, 1);
    }
    for (const [x, length] of [[14,13],[53,11],[100,15],[155,9],[188,12],[220,8],[307,12],[348,15],[405,9],[473,14],[501,10]]) {
      line(ctx, "#57382b", x, 126, x+2, 126+length, 2);
      line(ctx, "#57382b", x+2, 126+length, x-2, 129+length);
      line(ctx, "#a16a3e", x, 127, x+1, 125+length);
      line(ctx, "#795035", x+2, 132, x+6, 136);
    }
    // Grass cap, with a stepped edge and little blades.
    const top = [];
    for (let x = 0; x <= W; x += 4) top.push([x, 118 + Math.round(Math.sin(x * .035) * 1.5)]);
    polygon(ctx, "#394b2a", top.concat([[W,130],[0,130]]));
    polygon(ctx, "#4e873d", top.concat([[W,125],[0,125]]));
    const bright = top.map(function (p) { return [p[0], p[1]-2]; });
    polygon(ctx, "#81b94b", bright.concat([[W,121],[0,121]]));
    for (let x = 0; x < W; x += 3) {
      const y = 119 + Math.round(Math.sin(x * .035) * 1.5);
      const r = random();
      if (r > .33) rect(ctx, r > .72 ? "#a8ce5d" : "#669f3e", x, y-2-Math.floor(random()*3), 1, 3);
      if (r < .35) rect(ctx, "#5b933c", x, 123, 2, 3 + Math.floor(random()*3));
      if (r > .84) rect(ctx, "#c0d872", x, y-2, 3, 1);
    }
    for (const [x, y, c] of [[33,113,"#fff0a0"],[57,115,"#f9e5a1"],[119,112,"#f7a564"],[171,113,"#fff0a0"],[194,115,"#f7a564"],[321,113,"#fff0a0"],[342,114,"#f7a564"],[392,113,"#fff0a0"],[425,112,"#f7a564"],[482,114,"#fff0a0"]]) {
      rect(ctx, "#427b38", x, y, 1, 5); rect(ctx, c, x-1, y-1, 3, 2); rect(ctx, "#e8b344", x, y, 1, 1);
    }
    drawFence(ctx, 38, 117, 30);
    drawFence(ctx, 439, 116, 32);
    // A trail marker and a small ore cart give the surface a sense of scale.
    rect(ctx,"#65442d",76,106,3,13);
    rect(ctx,"#9e6836",77,107,1,11);
    rect(ctx,"#65442d",70,103,14,7);
    rect(ctx,"#bf8b45",71,104,12,5);
    line(ctx,"#6e4a2a",74,106,80,106);
    line(ctx,"#6e4a2a",79,105,81,106);
    line(ctx,"#6e4a2a",81,106,79,108);
    drawCart(ctx,391,116);
  }

  function drawCart(ctx,x,y) {
    rect(ctx,"#574638",x-3,y+2,32,2);
    rect(ctx,"#9f7746",x-2,y+2,30,1);
    nugget(ctx,x+6,y-12,5,0);
    nugget(ctx,x+13,y-15,5,1);
    nugget(ctx,x+20,y-12,5,2);
    polygon(ctx,"#4c3930",[[x,y-13],[x+26,y-13],[x+23,y-4],[x+4,y-4]]);
    polygon(ctx,"#a26b36",[[x+2,y-12],[x+24,y-12],[x+21,y-6],[x+5,y-6]]);
    rect(ctx,"#e0a453",x,y-13,26,2);
    rect(ctx,"#6d492d",x+4,y-9,18,1);
    rect(ctx,"#686267",x+5,y-12,2,7);
    rect(ctx,"#686267",x+19,y-12,2,7);
    for (const dx of [6,20]) {
      ellipse(ctx,"#403a38",x+dx,y-3,3,3);
      ellipse(ctx,"#8e8273",x+dx,y-3,1,1);
    }
  }

  function drawFence(ctx, x, y, width) {
    rect(ctx, "#77502d", x, y-8, width, 3);
    rect(ctx, "#ba874a", x, y-8, width, 1);
    for (let i = 0; i <= width; i += Math.floor(width/2)) {
      rect(ctx, "#68452b", x+i, y-13, 4, 15);
      rect(ctx, "#a5723b", x+i, y-13, 3, 13);
      rect(ctx, "#d6a15b", x+i, y-13, 3, 2);
    }
  }

  const GOLD_SHAPES = [
    [[-1,.12],[-.85,-.36],[-.57,-.39],[-.45,-.75],[-.15,-.79],[.04,-.57],[.28,-.9],[.61,-.72],[.65,-.48],[.92,-.29],[1,.13],[.79,.32],[.72,.62],[.29,.8],[-.06,.61],[-.47,.78],[-.84,.51]],
    [[-1,.2],[-.88,-.29],[-.59,-.42],[-.48,-.73],[-.12,-.62],[.13,-.86],[.57,-.73],[.65,-.42],[.95,-.25],[1,.15],[.78,.59],[.37,.56],[.22,.81],[-.38,.71],[-.78,.52]],
    [[-1,.1],[-.74,-.43],[-.39,-.79],[-.05,-.64],[.29,-.87],[.63,-.61],[.62,-.39],[.97,-.12],[.96,.28],[.57,.7],[.18,.63],[-.12,.8],[-.54,.62],[-.89,.39]]
  ];

  function nugget(ctx, x, y, r, variant) {
    const pts = GOLD_SHAPES[variant % 3];
    polygon(ctx, "#59311e", shifted(pts, x, y, r+1, r+1));
    polygon(ctx,"#a65a1c",shifted(pts,x,y,r*.9,r*.9));
    polygon(ctx,"#e99a23",shifted([[-.87,.07],[-.75,-.31],[-.51,-.37],[-.4,-.64],[-.17,-.66],[.04,-.46],[.29,-.76],[.52,-.61],[.58,-.39],[.81,-.22],[.85,.11],[.56,.39],[.34,.49],[-.02,.4],[-.32,.58],[-.66,.37]],x,y,r,r));
    polygon(ctx,"#ffc642",shifted([[-.87,.02],[-.73,-.31],[-.49,-.36],[-.38,-.63],[-.15,-.65],[.05,-.45],[.28,-.74],[.5,-.6],[.58,-.38],[.78,-.22],[.39,-.02],[.1,.17],[-.23,.1],[-.55,.31]],x,y,r,r));
    polygon(ctx,"#ffe47d",shifted([[-.74,-.29],[-.48,-.36],[-.37,-.62],[-.16,-.64],[.03,-.45],[-.19,-.19],[-.53,-.08]],x,y,r,r));
    polygon(ctx,"#ffdf67",shifted([[.08,-.42],[.29,-.74],[.51,-.58],[.56,-.39],[.33,-.2]],x,y,r,r));
    polygon(ctx,"#bd6a1a",shifted([[.39,-.02],[.78,-.22],[.85,.1],[.63,.3],[.34,.49],[.02,.4],[.1,.17]],x,y,r,r));
    polygon(ctx,"#d77b18",shifted([[-.55,.31],[-.23,.1],[.1,.17],[-.02,.4],[-.32,.58]],x,y,r,r));
    line(ctx,"#fff2a6",x-r*.43,y-r*.52,x-r*.21,y-r*.57,r > 12 ? 2 : 1);
    if (r > 12) {
      line(ctx,"#98551b",x-r*.3,y+r*.31,x+r*.05,y+r*.4);
      line(ctx,"#ffdc68",x+r*.35,y-r*.34,x+r*.52,y-r*.22);
      rect(ctx,"#fff0a1",x+r*.17,y-r*.59,2,2);
    }
  }

  function drawGold(ctx, x, y, r, id) {
    if (r >= 15) {
      nugget(ctx, x-r*.48, y+r*.23, r*.47, id+1);
      nugget(ctx, x+r*.43, y+r*.2, r*.53, id+2);
      nugget(ctx, x-r*.05, y-r*.1, r*.75, id);
    } else nugget(ctx, x, y, r, id);
  }

  function drawRock(ctx, x, y, r) {
    const shape = [[-1,.25],[-.87,-.36],[-.4,-.82],[.28,-.86],[.77,-.54],[1,.06],[.84,.56],[.32,.82],[-.47,.72]];
    polygon(ctx, "#392d32", shifted(shape,x,y,r+1,r+1));
    polygon(ctx, "#625664", shifted(shape,x,y,r*.9,r*.88));
    polygon(ctx, "#8d8182", shifted([[-.86,-.26],[-.39,-.73],[.26,-.77],[.65,-.5],[.31,-.12],[-.13,.04],[-.51,-.02]],x,y,r,r));
    polygon(ctx, "#aa9990", shifted([[-.7,-.31],[-.35,-.66],[.15,-.68],[-.13,-.4],[-.51,-.26]],x,y,r,r));
    polygon(ctx, "#4d424e", shifted([[.31,-.12],[.69,-.45],[.87,.04],[.71,.45],[.23,.65],[-.12,.47]],x,y,r,r));
    line(ctx, "#b3a29a", x-r*.56,y-r*.35,x-r*.26,y-r*.57);
    line(ctx, "#52454d", x-r*.51,y+r*.05,x-r*.13,y+r*.26);
    line(ctx, "#70616a", x-r*.13,y+r*.26,x+r*.08,y+r*.18);
  }

  function drawGem(ctx, x, y, r) {
    const shape = [[-.58,-.78],[.53,-.78],[.96,-.22],[.55,.35],[0,.94],[-.62,.32],[-.95,-.22]];
    polygon(ctx, "#303d4a", shifted(shape,x,y,r+1,r+1));
    polygon(ctx, "#198c99", shifted(shape,x,y,r*.91,r*.91));
    polygon(ctx, "#71e2d3", shifted([[-.53,-.7],[.49,-.7],[.28,-.24],[-.27,-.24]],x,y,r,r));
    polygon(ctx, "#42bfb9", shifted([[-.53,-.7],[-.27,-.24],[-.03,.8],[-.58,.28],[-.85,-.2]],x,y,r,r));
    polygon(ctx, "#36b7ad", shifted([[-.27,-.24],[.28,-.24],[-.03,.8]],x,y,r,r));
    polygon(ctx, "#137884", shifted([[.49,-.7],[.86,-.2],[.49,.3],[-.03,.8],[.28,-.24]],x,y,r,r));
    line(ctx, "#c5f8dd", x-r*.45,y-r*.53,x-r*.19,y-r*.62);
    rect(ctx, "#d9f7e3", x-r*.57,y-r*.36,2,2);
  }

  function drawBag(ctx, x, y, r) {
    const shape = [[-.42,-.47],[-.62,-.85],[-.2,-.75],[0,-.93],[.23,-.77],[.62,-.85],[.43,-.46],[.77,-.14],[.91,.37],[.68,.72],[.12,.88],[-.52,.76],[-.88,.44],[-.85,.02]];
    polygon(ctx, "#512e2a", shifted(shape,x,y,r+1,r+1));
    polygon(ctx, "#ad5140", shifted(shape,x,y,r*.88,r*.88));
    polygon(ctx, "#d6764b", shifted([[-.39,-.4],[.25,-.4],[.52,-.1],[.33,.42],[-.24,.64],[-.69,.38],[-.64,.02]],x,y,r,r));
    rect(ctx, "#f4b74d", x-r*.45,y-r*.46,r*.9,2);
    // A tiny question mark.
    const q = ["111","001","011","010","000","010"];
    for (let yy=0; yy<q.length; yy++) for (let xx=0; xx<3; xx++) if (q[yy][xx] === "1") rect(ctx, "#ffe08a", x+xx-1, y+yy-2, 1, 1);
  }

  function drawItemShape(ctx, item) {
    if (item.type === "gold") drawGold(ctx, item.x, item.y, item.radius, item.id);
    else if (item.type === "rock") drawRock(ctx, item.x, item.y, item.radius);
    else if (item.type === "gem") drawGem(ctx, item.x, item.y, item.radius);
    else drawBag(ctx, item.x, item.y, item.radius);
  }

  const itemSprites = new Map();
  function drawItem(ctx, item) {
    const key = item.type + ":" + item.radius + ":" + (item.id % 3);
    let sprite = itemSprites.get(key);
    if (!sprite) {
      const margin = item.radius + 5;
      const [canvas, spriteCtx] = layerCanvas(margin * 2, margin * 2);
      drawItemShape(spriteCtx, Object.assign({}, item, {x:margin,y:margin}));
      sprite = {canvas, margin};
      itemSprites.set(key,sprite);
    }
    ctx.drawImage(sprite.canvas,Math.round(item.x-sprite.margin),Math.round(item.y-sprite.margin));
  }

  function drawMinerAndWinch(ctx, tick, motion) {
    // Timber platform, braces, and the iron pulley housing.
    polygon(ctx, "#49302a", [[229,120],[283,120],[283,128],[278,128],[271,139],[265,139],[270,127],[243,127],[248,139],[241,139],[234,128],[229,128]]);
    polygon(ctx, "#a96e36", [[234,125],[240,125],[247,136],[243,136]]);
    polygon(ctx, "#a96e36", [[273,125],[279,125],[272,136],[268,136]]);
    rect(ctx, "#563a27", 226,118,60,9);
    rect(ctx, "#b77b37", 228,119,56,5);
    rect(ctx, "#e1a856", 228,119,56,2);
    rect(ctx, "#86522c", 228,124,56,2);
    for (const x of [233,247,265,279]) { rect(ctx, "#684325", x,121,2,2); }
    for (const x of [240,257,274]) rect(ctx, "#85522d", x,122,5,1);
    rect(ctx, "#34343a", 247,126,18,11);
    rect(ctx, "#59616a", 249,127,14,8);
    ellipse(ctx, "#34343a", 256,133,7,7);
    ellipse(ctx, "#a27943", 256,133,5,5);
    ellipse(ctx, "#e4b85b", 255,132,3,3);
    rect(ctx, "#665344", 255,132,3,3);

    // Miner: boots, overalls, arms, face, beard, and helmet.
    const ox = 256, oy = 118;
    const scale = 1.18;
    const P = function (color, points) { polygon(ctx,color,shifted(points,ox,oy,scale,scale)); };
    const R = function (color,x,y,w,h) { rect(ctx,color,ox+x*scale,oy+y*scale,w*scale,h*scale); };
    P("#42332b", [[-14,-6],[-12,-14],[-8,-18],[8,-18],[13,-14],[15,-5],[11,-2],[-11,-2]]);
    P("#356078", [[-10,-15],[-6,-17],[7,-17],[11,-13],[10,-5],[-10,-5]]);
    P("#50859a", [[-8,-15],[-4,-15],[-4,-10],[4,-10],[4,-15],[8,-15],[8,-6],[-8,-6]]);
    R("#e4b94c",-6,-11,2,2); R("#e4b94c",4,-11,2,2);
    R("#2e5367",-2,-10,5,3); R("#75a1aa",-1,-10,3,1);
    P("#43302a", [[-14,-7],[-4,-7],[-3,-1],[-15,-1],[-16,-3]]);
    P("#43302a", [[4,-7],[13,-7],[16,-3],[15,0],[3,0]]);
    R("#80502d",-14,-5,9,3); R("#80502d",5,-5,9,3);
    R("#ba8043",-13,-5,6,1); R("#ba8043",6,-5,6,1);
    P("#443127", [[-11,-20],[-16,-18],[-19,-13],[-18,-9],[-14,-8],[-10,-12],[-7,-17]]);
    P("#bd7940", [[-12,-18],[-15,-16],[-17,-12],[-16,-10],[-13,-11],[-10,-16]]);
    const arm = motion === "back" ? Math.round(Math.sin(tick*12)*2) : 0;
    P("#443127", [[8,-20],[14,-18],[18,-14+arm],[19,-10+arm],[15,-8+arm],[11,-12],[8,-13]]);
    P("#c38346", [[11,-18],[14,-16],[17,-13+arm],[16,-11+arm],[13,-13],[10,-15]]);
    R("#ebad61",16,-13+arm,3,3);
    P("#46332b", [[-11,-34],[-7,-38],[7,-38],[13,-33],[14,-23],[11,-18],[6,-14],[-4,-14],[-11,-18],[-14,-25]]);
    P("#e4a263", [[-10,-32],[-6,-35],[7,-35],[11,-31],[11,-23],[8,-20],[-8,-20],[-11,-24]]);
    R("#efb778",-9,-30,17,5);
    R("#553629",-7,-29,3,4); R("#553629",4,-29,3,4);
    R("#fff0c5",-6,-29,1,1); R("#fff0c5",5,-29,1,1);
    P("#765642", [[-12,-25],[-8,-23],[-3,-24],[0,-22],[4,-24],[9,-23],[12,-25],[12,-20],[8,-15],[3,-13],[-3,-14],[-8,-16],[-12,-20]]);
    P("#f0d7a0", [[-11,-24],[-7,-22],[-3,-23],[0,-21],[4,-23],[9,-22],[11,-24],[10,-20],[6,-17],[2,-15],[-3,-16],[-8,-18],[-11,-21]]);
    P("#fff0c7", [[-9,-23],[-4,-22],[-1,-20],[-3,-18],[-7,-20]]);
    R("#fff0c7",0,-20,3,4); R("#d6b481",5,-20,2,3);
    R("#dc8750",-2,-25,4,3); R("#f1aa67",-1,-25,3,2);
    // Hat crown and lamp.
    P("#4b3527", [[-15,-32],[-14,-38],[-10,-42],[-6,-44],[5,-44],[10,-42],[13,-38],[14,-33],[16,-32],[16,-30],[-16,-30]]);
    P("#e49a28", [[-13,-34],[-12,-38],[-8,-41],[-5,-42],[5,-42],[9,-40],[12,-36],[12,-33]]);
    P("#ffc94b", [[-12,-36],[-10,-39],[-5,-42],[3,-42],[5,-39],[2,-34],[-12,-34]]);
    R("#ffe18a",-8,-40,8,2);
    R("#9f6425",-15,-33,30,3); R("#ffd164",-15,-33,30,1);
    R("#c07b20",-11,-36,2,2); R("#c07b20",9,-36,2,2);
    R("#554331",-3,-40,7,7);
    R("#d59a37",-2,-39,5,5);
    R("#fff0a2",-1,-38,3,3);
  }

  function drawHook(ctx, game) {
    const hook = game.hook, p = hookPoint(hook.angle, hook.length);
    const sin = Math.sin(hook.angle), cos = Math.cos(hook.angle);
    line(ctx, "#443429", WORLD.originX-1, WORLD.originY, p.x-1, p.y, 3);
    line(ctx, "#d2a66a", WORLD.originX, WORLD.originY, p.x, p.y, 1);
    for (let d=4; d<hook.length-2; d+=5) {
      const x = WORLD.originX+sin*d, y = WORLD.originY+cos*d;
      rect(ctx, "#8f693f", x-1,y,2,1);
    }
    const at = function (u,v) { return [p.x+u*cos+v*sin,p.y-u*sin+v*cos]; };
    const claw = function (points) { return points.map(function (v) { return at(v[0],v[1]); }); };
    polygon(ctx, "#34343a", claw([[-3,-4],[3,-4],[4,-1],[3,2],[-3,2],[-4,-1]]));
    polygon(ctx, "#a0a29a", claw([[-2,-3],[2,-3],[2,0],[-2,0]]));
    polygon(ctx, "#34343a", claw([[-2,0],[-6,2],[-7,6],[-4,9],[-2,9],[-4,5],[0,2],[4,5],[2,9],[4,9],[7,6],[6,2],[2,0]]));
    polygon(ctx, "#8f9690", claw([[-2,1],[-5,3],[-5,6],[-3,7],[-4,5],[0,2],[4,5],[3,7],[5,6],[5,3],[2,1]]));
    if (hook.cargo) {
      const cargo = Object.assign({}, hook.cargo);
      const center = at(0, 7+cargo.radius*.7);
      cargo.x = Math.round(center[0]); cargo.y = Math.round(center[1]);
      drawItem(ctx, cargo);
    }
  }

  function sparkle(ctx, x, y, size, color) {
    rect(ctx, color, x, y-size, 1, size*2+1);
    rect(ctx, color, x-size, y, size*2+1, 1);
    if (size > 2) rect(ctx, "#fff4b2", x-1, y-1, 3, 3);
  }

  const DIGITS = {
    "+":["000","010","111","010","000"], "0":["111","101","101","101","111"],
    "1":["010","110","010","010","111"], "2":["111","001","111","100","111"],
    "3":["111","001","111","001","111"], "4":["101","101","111","001","001"],
    "5":["111","100","111","001","111"], "6":["111","100","111","101","111"],
    "7":["111","001","010","010","010"], "8":["111","101","111","101","111"],
    "9":["111","101","111","001","111"]
  };

  function pixelText(ctx, text, x, y) {
    function draw(color, offset) {
      for (let i=0; i<text.length; i++) {
        const glyph = DIGITS[text[i]];
        if (!glyph) continue;
        for (let yy=0; yy<5; yy++) for (let xx=0; xx<3; xx++) if (glyph[yy][xx] === "1") rect(ctx,color,x+i*8+xx*2+offset,y+yy*2+offset,2,2);
      }
    }
    draw("#4b3025",2); draw("#ffe184",0);
  }

  function createRenderer(canvas) {
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    const [sky, skyCtx] = layerCanvas(W,H); drawSky(skyCtx);
    const [land, landCtx] = layerCanvas(W,H); drawLandscape(landCtx);
    const clouds = [cloudSprite(.92,0),cloudSprite(.58,1),cloudSprite(.72,1),cloudSprite(.44,0)];
    const bursts = [];
    const floats = [];
    return {
      burst: function (x,y,type) { bursts.push({x,y,type,age:0}); },
      score: function (value) { floats.push({value,age:0}); },
      clear: function () { bursts.length = 0; floats.length = 0; },
      draw: function (game, time, dt, still) {
        ctx.drawImage(sky,0,0);
        const cloudTime = still ? 0 : time;
        const cloudPositions = [[34,25,.65],[180,35,.43],[333,12,.48],[450,51,.36]];
        cloudPositions.forEach(function (p,i) {
          const width = clouds[i].width;
          let x = ((p[0] + cloudTime*p[2] + width) % (W+width*2)) - width;
          ctx.drawImage(clouds[i],Math.round(x),p[1]);
        });
        ctx.drawImage(land,0,0);
        drawHook(ctx, game);
        for (const item of game.items) if (!item.taken) {
          drawItem(ctx,item);
          if ((item.type === "gold" || item.type === "gem") && (still ? item.id % 3 === 0 : Math.sin(time*1.9+item.id*2.1) > .79)) {
            const x = Math.round(item.x-item.radius*.43), y = Math.round(item.y-item.radius*.55);
            sparkle(ctx,x,y,item.radius > 14 ? 3 : 2,"#fff1a0");
          }
        }
        drawMinerAndWinch(ctx,time,game.hook.motion);
        for (let i=bursts.length-1; i>=0; i--) {
          const b=bursts[i]; b.age+=dt;
          if (b.age>.55) { bursts.splice(i,1); continue; }
          for (let j=0;j<7;j++) {
            const a=j*Math.PI*2/7, distance=4+b.age*35;
            rect(ctx,b.type === "rock" ? "#b0a198" : "#ffe28a",b.x+Math.cos(a)*distance,b.y+Math.sin(a)*distance+b.age*b.age*12,2,2);
          }
        }
        for (let i=floats.length-1; i>=0; i--) {
          const f=floats[i]; f.age+=dt;
          if (f.age>1.2) { floats.splice(i,1); continue; }
          const text="+"+f.value;
          pixelText(ctx,text,Math.round(256-text.length*4),Math.round(151-f.age*16));
        }
      }
    };
  }

  root.GoldArt = { createRenderer };
})(globalThis);
