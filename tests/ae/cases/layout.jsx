/* Layout & Transform cases. See tests/ae/expect.mjs for the expected results.
 * Geometry is checked against After Effects' own toWorld() through an expression on a probe
 * layer, so the host's matrix math is never used to check itself. */
(function () {
    var T = SahajT;

    function args(o) {
        var a = { extents: true, masks: false, ignoreTextAnimators: false };
        for (var k in o) { if (o.hasOwnProperty(k)) { a[k] = o[k]; } }
        return a;
    }

    function solid(comp, name, w, h) {
        return comp.layers.addSolid([0.5, 0.5, 0.5], name, w, h, 1);
    }

    function xf(l, m) {
        return l.property("ADBE Transform Group").property(m);
    }

    function probe(comp) {
        var n = comp.layers.addNull();
        n.name = "Probe";
        n.property("ADBE Effect Parade").addProperty("ADBE Point3D Control");
        return n;
    }

    /** After Effects' toWorld() of a layer-space point, at the current time. */
    function world(comp, name, p) {
        var prop = comp.layer("Probe").property("ADBE Effect Parade").property(1).property(1);
        prop.expression = 'var p = thisComp.layer("' + name + '").toWorld([' + p[0] + "," + p[1] + "," + (p[2] || 0) + "]); [p[0], p[1], p.length > 2 ? p[2] : 0]";
        var v = prop.valueAtTime(comp.time, false);
        return [T.r(v[0]), T.r(v[1]), T.r(v[2])];
    }

    function rect(l, t) {
        var r = l.sourceRectAtTime(t, true);
        return [[r.left, r.top], [r.left + r.width, r.top], [r.left + r.width, r.top + r.height], [r.left, r.top + r.height]];
    }

    /** World positions of a layer's four content corners. */
    function corners(comp, name) {
        var c = rect(comp.layer(name), comp.time);
        var out = [];
        for (var i = 0; i < 4; i++) { out.push(world(comp, name, [c[i][0], c[i][1], 0])); }
        return out;
    }

    function box(comp, name) {
        var c = corners(comp, name);
        var b = { x0: 1e9, y0: 1e9, z0: 1e9, x1: -1e9, y1: -1e9, z1: -1e9 };
        for (var i = 0; i < 4; i++) {
            b.x0 = Math.min(b.x0, c[i][0]); b.x1 = Math.max(b.x1, c[i][0]);
            b.y0 = Math.min(b.y0, c[i][1]); b.y1 = Math.max(b.y1, c[i][1]);
            b.z0 = Math.min(b.z0, c[i][2]); b.z1 = Math.max(b.z1, c[i][2]);
        }
        return b;
    }

    function boxes(comp, names) {
        var o = {};
        for (var i = 0; i < names.length; i++) { o[names[i]] = box(comp, names[i]); }
        return o;
    }

    /** Select layers by name, in this order (the order matters for First / Last). */
    function pick(comp, names) {
        T.deselectAll(comp);
        for (var i = 0; i < names.length; i++) { comp.layer(names[i]).selected = true; }
    }

    function val(l, m) {
        return T.r(xf(l, m).value);
    }

    SAHAJ_CASES["lay.toworld"] = function () {
        var comp = T.freshComp("LAY world");
        probe(comp);
        var a = solid(comp, "A2", 200, 100);
        xf(a, "ADBE Anchor Point").setValue([30, 20]);
        xf(a, "ADBE Position").setValue([500, 400]);
        xf(a, "ADBE Scale").setValue([150, -80]);
        xf(a, "ADBE Rotate Z").setValue(35);
        var b = solid(comp, "B3", 300, 200);
        b.threeDLayer = true;
        xf(b, "ADBE Anchor Point").setValue([10, 20, 5]);
        xf(b, "ADBE Position").setValue([800, 300, -200]);
        xf(b, "ADBE Scale").setValue([120, 90, 110]);
        xf(b, "ADBE Rotate X").setValue(25);
        xf(b, "ADBE Rotate Y").setValue(-40);
        xf(b, "ADBE Rotate Z").setValue(15);
        xf(b, "ADBE Orientation").setValue([10, 30, 50]);
        var n = comp.layers.addNull();
        n.name = "N";
        xf(n, "ADBE Position").setValue([300, 200]);
        xf(n, "ADBE Rotate Z").setValue(20);
        xf(n, "ADBE Scale").setValue([80, 120]);
        var c = solid(comp, "C", 100, 100);
        c.parent = n;
        xf(c, "ADBE Position").setValue([40, 60]);
        xf(c, "ADBE Rotate Z").setValue(-15);
        var d = solid(comp, "D3", 50, 80);
        d.threeDLayer = true;
        d.parent = comp.layer("B3");
        xf(d, "ADBE Position").setValue([30, -40, 25]);
        xf(d, "ADBE Rotate Y").setValue(60);
        xf(d, "ADBE Orientation").setValue([0, 0, 90]);
        var names = ["A2", "B3", "C", "D3"];
        var flat = [[0, 0, 0], [100, 0, 0], [0, 100, 0], [37, 53, 0]];
        var req = [];
        var expr = [];
        for (var i = 0; i < names.length; i++) {
            var pts = flat.slice(0);
            if (names[i] === "B3" || names[i] === "D3") { pts.push([0, 0, 100]); pts.push([12, -7, 40]); }
            for (var j = 0; j < pts.length; j++) {
                req.push([comp.layer(names[i]).index, pts[j][0], pts[j][1], pts[j][2]]);
                expr.push(world(comp, names[i], pts[j]));
            }
        }
        return { res: T.call("layout.toWorld", { points: req }), expr: expr };
    };

    function threeSolids(comp) {
        probe(comp);
        var a = solid(comp, "A", 200, 200);
        xf(a, "ADBE Position").setValue([500, 300]);
        var b = solid(comp, "B", 100, 300);
        xf(b, "ADBE Position").setValue([900, 700]);
        xf(b, "ADBE Scale").setValue([50, 50]);
        var c = solid(comp, "C", 300, 100);
        xf(c, "ADBE Position").setValue([1200, 500]);
        xf(c, "ADBE Rotate Z").setValue(45);
    }

    SAHAJ_CASES["lay.align.comp"] = function () {
        var comp = T.freshComp("LAY align comp");
        threeSolids(comp);
        var before = boxes(comp, ["A", "B", "C"]);
        pick(comp, ["A", "B", "C"]);
        var res = T.call("layout.align", args({ to: "comp", x: "min", y: null, z: null, group: false, keys: "cti" }));
        return { res: res, before: before, after: boxes(comp, ["A", "B", "C"]), W: comp.width };
    };

    SAHAJ_CASES["lay.align.group"] = function () {
        var comp = T.freshComp("LAY align group");
        threeSolids(comp);
        var before = boxes(comp, ["A", "B", "C"]);
        pick(comp, ["A", "B", "C"]);
        var res = T.call("layout.align", args({ to: "comp", x: "max", y: "center", z: null, group: true, keys: "cti" }));
        return { res: res, before: before, after: boxes(comp, ["A", "B", "C"]), W: comp.width, H: comp.height };
    };

    SAHAJ_CASES["lay.align.selection"] = function () {
        var comp = T.freshComp("LAY align sel");
        threeSolids(comp);
        var before = boxes(comp, ["A", "B", "C"]);
        pick(comp, ["A", "B", "C"]);
        var res = T.call("layout.align", args({ to: "selection", x: null, y: "center", z: null, group: false, keys: "cti" }));
        var mid = boxes(comp, ["A", "B", "C"]);
        // Key object: B is picked first, so it stays and the others take its top edge.
        pick(comp, ["B", "C", "A"]);
        var res2 = T.call("layout.align", args({ to: "first", x: null, y: "min", z: null, group: false, keys: "cti" }));
        return { res: res, res2: res2, before: before, mid: mid, after: boxes(comp, ["A", "B", "C"]) };
    };

    SAHAJ_CASES["lay.align.keys"] = function () {
        var comp = T.freshComp("LAY align keys");
        probe(comp);
        var names = ["KA", "KB"];
        for (var i = 0; i < 2; i++) {
            var l = solid(comp, names[i], 200, 200);
            xf(l, "ADBE Position").setValueAtTime(0, [200, 300 + i * 300]);
            xf(l, "ADBE Position").setValueAtTime(1, [600, 300 + i * 300]);
        }
        comp.time = 0.5;
        pick(comp, ["KA"]);
        var r1 = T.call("layout.align", args({ to: "comp", x: "min", y: null, z: null, group: false, keys: "cti" }));
        pick(comp, ["KB"]);
        var r2 = T.call("layout.align", args({ to: "comp", x: "min", y: null, z: null, group: false, keys: "all" }));
        return { r1: r1, r2: r2, ka: T.dumpKeys(xf(comp.layer("KA"), "ADBE Position")), kb: T.dumpKeys(xf(comp.layer("KB"), "ADBE Position")) };
    };

    SAHAJ_CASES["lay.align.parented"] = function () {
        var comp = T.freshComp("LAY align parent");
        probe(comp);
        var n = solid(comp, "P", 100, 100);
        xf(n, "ADBE Position").setValue([960, 540]);
        xf(n, "ADBE Rotate Z").setValue(30);
        xf(n, "ADBE Scale").setValue([50, 50]);
        var k = solid(comp, "K", 200, 200);
        k.parent = n;
        xf(k, "ADBE Position").setValue([100, 50]);
        var before = boxes(comp, ["P", "K"]);
        pick(comp, ["K"]);
        var r1 = T.call("layout.align", args({ to: "comp", x: "min", y: null, z: null, group: false, keys: "cti" }));
        var childOnly = boxes(comp, ["P", "K"]);
        // Parent and child together: the child must not move twice.
        pick(comp, ["P", "K"]);
        var r2 = T.call("layout.align", args({ to: "comp", x: "max", y: null, z: null, group: false, keys: "cti" }));
        return { r1: r1, r2: r2, before: before, childOnly: childOnly, both: boxes(comp, ["P", "K"]), W: comp.width };
    };

    SAHAJ_CASES["lay.align.3d"] = function () {
        var comp = T.freshComp("LAY align 3d");
        probe(comp);
        var a = solid(comp, "Z1", 200, 200);
        a.threeDLayer = true;
        xf(a, "ADBE Position").setValue([500, 500, 0]);
        var b = solid(comp, "Z2", 200, 200);
        b.threeDLayer = true;
        xf(b, "ADBE Position").setValue([900, 500, -300]);
        var c = solid(comp, "F2", 200, 200);
        xf(c, "ADBE Position").setValue([1300, 500]);
        pick(comp, ["Z1", "Z2", "F2"]);
        var res = T.call("layout.align", args({ to: "selection", x: null, y: null, z: "min", group: false, keys: "cti" }));
        var front = [val(comp.layer("Z1"), "ADBE Position"), val(comp.layer("Z2"), "ADBE Position"), val(comp.layer("F2"), "ADBE Position")];
        pick(comp, ["Z1", "Z2"]);
        var res2 = T.call("layout.align", args({ to: "comp", x: null, y: null, z: "zero", group: false, keys: "cti" }));
        return { res: res, res2: res2, front: front, zero: [val(comp.layer("Z1"), "ADBE Position"), val(comp.layer("Z2"), "ADBE Position")] };
    };

    SAHAJ_CASES["lay.distribute"] = function () {
        var comp = T.freshComp("LAY distribute");
        probe(comp);
        var widths = [100, 200, 50, 150];
        var xs = [100, 500, 900, 1600];
        var names = ["D1", "D2", "D3", "D4"];
        for (var i = 0; i < 4; i++) {
            var l = solid(comp, names[i], widths[i], 100);
            xf(l, "ADBE Position").setValue([xs[i], 300 + i * 40]);
        }
        pick(comp, ["D3", "D1", "D4", "D2"]);
        var res = T.call("layout.distribute", args({ axis: "x", mode: "auto", measure: "gaps", spacing: 0, keys: "cti" }));
        var gaps = boxes(comp, names);
        var res2 = T.call("layout.distribute", args({ axis: "x", mode: "manual", measure: "centers", spacing: 300, keys: "cti" }));
        var centers = boxes(comp, names);
        var res3 = T.call("layout.distribute", args({ axis: "y", mode: "manual", measure: "gaps", spacing: 10, keys: "cti" }));
        return { res: res, res2: res2, res3: res3, gaps: gaps, centers: centers, vertical: boxes(comp, names) };
    };

    function grid5(comp) {
        probe(comp);
        var pos = [[300, 200], [1500, 900], [700, 600], [1100, 300], [200, 800]];
        var names = [];
        for (var i = 0; i < 5; i++) {
            var l = solid(comp, "G" + (i + 1), 100 + (i % 2) * 60, 100);
            xf(l, "ADBE Position").setValue(pos[i]);
            names.push("G" + (i + 1));
        }
        pick(comp, names);
        return names;
    }

    function arrangeArgs(o) {
        var a = {
            direction: "rows", layout: "count", count: 3, size: 1000, gap: 10, lineGap: 20, cells: "uniform", order: "selection",
            place: "keep", keys: "cti", live: false
        };
        for (var k in o) { if (o.hasOwnProperty(k)) { a[k] = o[k]; } }
        return args(a);
    }

    SAHAJ_CASES["lay.arrange"] = function () {
        var comp = T.freshComp("LAY arrange");
        var names = grid5(comp);
        var before = boxes(comp, names);
        var res = T.call("layout.arrange", arrangeArgs({}));
        return { res: res, before: before, after: boxes(comp, names) };
    };

    SAHAJ_CASES["lay.arrange.live"] = function () {
        var comp = T.freshComp("LAY arrange live");
        var names = grid5(comp);
        var r1 = T.call("layout.arrange", arrangeArgs({ count: 2, live: true }));
        var r2 = T.call("layout.arrange", arrangeArgs({ count: 4, cells: "own", place: "center", live: true }));
        var live = boxes(comp, names);
        var comp2 = T.freshComp("LAY arrange once");
        grid5(comp2);
        var r3 = T.call("layout.arrange", arrangeArgs({ count: 4, cells: "own", place: "center", live: false }));
        return { r1: r1, r2: r2, r3: r3, live: live, once: boxes(comp2, names), W: comp2.width, H: comp2.height };
    };

    SAHAJ_CASES["lay.anchor.center"] = function () {
        var comp = T.freshComp("LAY anchor center");
        probe(comp);
        var a = solid(comp, "A", 200, 100);
        xf(a, "ADBE Anchor Point").setValue([0, 0]);
        xf(a, "ADBE Position").setValue([600, 400]);
        xf(a, "ADBE Rotate Z").setValue(30);
        xf(a, "ADBE Scale").setValue([150, 80]);
        var before = corners(comp, "A");
        pick(comp, ["A"]);
        var res = T.call("layout.anchor", args({ to: "each", point: [0.5, 0.5], rotationLock: true }));
        return { res: res, before: before, after: corners(comp, "A"), anchor: val(a, "ADBE Anchor Point") };
    };

    SAHAJ_CASES["lay.anchor.rotlock"] = function () {
        var comp = T.freshComp("LAY anchor lock");
        probe(comp);
        var names = ["R1", "R2"];
        for (var i = 0; i < 2; i++) {
            var l = solid(comp, names[i], 200, 100);
            xf(l, "ADBE Position").setValue([800, 300 + i * 400]);
            xf(l, "ADBE Rotate Z").setValue(30);
        }
        var before = { R1: corners(comp, "R1"), R2: corners(comp, "R2") };
        var aabb = box(comp, "R2");
        pick(comp, ["R1"]);
        var r1 = T.call("layout.anchor", args({ to: "each", point: [0, 0], rotationLock: true }));
        pick(comp, ["R2"]);
        var r2 = T.call("layout.anchor", args({ to: "each", point: [0, 0], rotationLock: false }));
        var a2 = val(comp.layer("R2"), "ADBE Anchor Point");
        return {
            r1: r1, r2: r2, before: before, after: { R1: corners(comp, "R1"), R2: corners(comp, "R2") }, aabb: aabb,
            a1: val(comp.layer("R1"), "ADBE Anchor Point"), a2world: world(comp, "R2", a2)
        };
    };

    SAHAJ_CASES["lay.anchor.animated"] = function () {
        var comp = T.freshComp("LAY anchor keys");
        probe(comp);
        var a = solid(comp, "A", 200, 200);
        xf(a, "ADBE Position").setValueAtTime(0, [300, 300]);
        xf(a, "ADBE Position").setValueAtTime(1, [900, 500]);
        xf(a, "ADBE Rotate Z").setValue(20);
        xf(a, "ADBE Scale").setValue([150, 150]);
        comp.time = 0;
        var b0 = corners(comp, "A");
        comp.time = 1;
        var b1 = corners(comp, "A");
        comp.time = 0.5;
        pick(comp, ["A"]);
        var res = T.call("layout.anchor", args({ to: "each", point: [0, 0], rotationLock: true }));
        comp.time = 0;
        var a0 = corners(comp, "A");
        comp.time = 1;
        var a1 = corners(comp, "A");
        return { res: res, before: [b0, b1], after: [a0, a1], keys: xf(a, "ADBE Position").numKeys, anchor: val(a, "ADBE Anchor Point") };
    };

    SAHAJ_CASES["lay.anchor.first"] = function () {
        var comp = T.freshComp("LAY anchor first");
        probe(comp);
        var p = solid(comp, "P", 200, 200);
        xf(p, "ADBE Position").setValue([400, 400]);
        var q = solid(comp, "Q", 100, 100);
        xf(q, "ADBE Position").setValue([1000, 300]);
        xf(q, "ADBE Anchor Point").setValue([20, 80]);
        xf(q, "ADBE Rotate Z").setValue(-25);
        var r = solid(comp, "R", 300, 100);
        xf(r, "ADBE Position").setValue([1400, 800]);
        xf(r, "ADBE Scale").setValue([60, 120]);
        var before = { P: corners(comp, "P"), R: corners(comp, "R") };
        var qAnchor = val(q, "ADBE Anchor Point");
        pick(comp, ["Q", "P", "R"]);
        var res = T.call("layout.anchor", args({ to: "first", point: [0.5, 0.5], rotationLock: true }));
        return {
            res: res, before: before, after: { P: corners(comp, "P"), R: corners(comp, "R") },
            q: world(comp, "Q", val(q, "ADBE Anchor Point")), qAnchorBefore: qAnchor, qAnchor: val(q, "ADBE Anchor Point"),
            p: world(comp, "P", val(comp.layer("P"), "ADBE Anchor Point")), r: world(comp, "R", val(comp.layer("R"), "ADBE Anchor Point"))
        };
    };

    SAHAJ_CASES["lay.anchor.masks"] = function () {
        var comp = T.freshComp("LAY anchor masks");
        probe(comp);
        var m = solid(comp, "M", 200, 200);
        var mask = m.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
        var s = new Shape();
        s.vertices = [[100, 0], [200, 0], [200, 200], [100, 200]];
        s.closed = true;
        mask.property("ADBE Mask Shape").setValue(s);
        var n = solid(comp, "N", 200, 200);
        var mask2 = n.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
        mask2.property("ADBE Mask Shape").setValue(s);
        pick(comp, ["M"]);
        var r1 = T.call("layout.anchor", args({ to: "each", point: [0.5, 0.5], rotationLock: true, masks: true }));
        pick(comp, ["N"]);
        var r2 = T.call("layout.anchor", args({ to: "each", point: [0.5, 0.5], rotationLock: true, masks: false }));
        return { r1: r1, r2: r2, m: val(m, "ADBE Anchor Point"), n: val(n, "ADBE Anchor Point") };
    };

    SAHAJ_CASES["lay.flip"] = function () {
        var comp = T.freshComp("LAY flip");
        probe(comp);
        var f = solid(comp, "F", 200, 100);
        xf(f, "ADBE Anchor Point").setValue([20, 10]);
        xf(f, "ADBE Position").setValue([700, 400]);
        xf(f, "ADBE Rotate Z").setValue(30);
        xf(f, "ADBE Scale").setValue([120, 90]);
        var before = corners(comp, "F");
        pick(comp, ["F"]);
        var res = T.call("layout.flip", args({ axis: "h", group: false }));
        return { res: res, before: before, after: corners(comp, "F"), rot: val(f, "ADBE Rotate Z"), scale: val(f, "ADBE Scale") };
    };

    SAHAJ_CASES["lay.flip.3d"] = function () {
        var comp = T.freshComp("LAY flip 3d");
        probe(comp);
        var f = solid(comp, "F3", 200, 100);
        f.threeDLayer = true;
        xf(f, "ADBE Anchor Point").setValue([30, 10, 0]);
        xf(f, "ADBE Position").setValue([700, 400, 100]);
        xf(f, "ADBE Rotate X").setValue(20);
        xf(f, "ADBE Rotate Y").setValue(30);
        xf(f, "ADBE Rotate Z").setValue(40);
        xf(f, "ADBE Orientation").setValue([10, 20, 30]);
        var g = solid(comp, "G3", 200, 100);
        g.threeDLayer = true;
        xf(g, "ADBE Position").setValue([1200, 600, -50]);
        xf(g, "ADBE Rotate X").setValue(-35);
        xf(g, "ADBE Rotate Y").setValue(15);
        xf(g, "ADBE Orientation").setValue([40, 0, 70]);
        var before = { F3: corners(comp, "F3"), G3: corners(comp, "G3") };
        pick(comp, ["F3"]);
        var r1 = T.call("layout.flip", args({ axis: "h", group: false }));
        pick(comp, ["G3"]);
        var r2 = T.call("layout.flip", args({ axis: "v", group: false }));
        return { r1: r1, r2: r2, before: before, after: { F3: corners(comp, "F3"), G3: corners(comp, "G3") } };
    };

    SAHAJ_CASES["lay.flip.group"] = function () {
        var comp = T.freshComp("LAY flip group");
        probe(comp);
        var a = solid(comp, "A", 200, 100);
        xf(a, "ADBE Position").setValue([300, 400]);
        var b = solid(comp, "B", 100, 300);
        xf(b, "ADBE Position").setValue([1000, 500]);
        xf(b, "ADBE Rotate Z").setValue(10);
        var before = boxes(comp, ["A", "B"]);
        pick(comp, ["A", "B"]);
        var res = T.call("layout.flip", args({ axis: "h", group: true }));
        return { res: res, before: before, after: boxes(comp, ["A", "B"]), sa: val(a, "ADBE Scale"), sb: val(b, "ADBE Scale"), rb: val(b, "ADBE Rotate Z") };
    };

    SAHAJ_CASES["lay.flip.keys"] = function () {
        var comp = T.freshComp("LAY flip keys");
        probe(comp);
        var a = solid(comp, "A", 200, 100);
        var rot = xf(a, "ADBE Rotate Z");
        rot.setValueAtTime(0, 0);
        rot.setValueAtTime(1, 90);
        rot.setValueAtTime(2, 180);
        rot.setTemporalEaseAtKey(1, [new KeyframeEase(0, 33)], [new KeyframeEase(50, 40)]);
        rot.setTemporalEaseAtKey(2, [new KeyframeEase(30, 60)], [new KeyframeEase(0, 33)]);
        rot.setInterpolationTypeAtKey(2, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.LINEAR);
        rot.setInterpolationTypeAtKey(3, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
        pick(comp, ["A"]);
        var res = T.call("layout.flip", args({ axis: "v", group: false }));
        return { res: res, keys: T.dumpKeys(rot), scale: val(a, "ADBE Scale") };
    };

    function gridLayers(comp) {
        var out = [];
        for (var i = 1; i <= comp.numLayers; i++) {
            var l = comp.layer(i);
            if (l.comment === "sahaj:grids") {
                out.push({ index: i, guide: l.guideLayer, locked: l.locked, groups: l.property("ADBE Root Vectors Group").numProperties });
            }
        }
        return out;
    }

    SAHAJ_CASES["grids"] = function () {
        var comp = T.freshComp("LAY grids");
        var s = solid(comp, "S", 100, 100);
        pick(comp, ["S"]);
        var g = function (kind) { return { kind: kind, flipH: false, flipV: false, count: 4 }; };
        var r0 = T.call("grids.apply", { grids: [g("thirds")], color: [1, 0, 0], opacity: 60, width: 2, updateOnly: true });
        var none = gridLayers(comp);
        var r1 = T.call("grids.apply", { grids: [g("thirds"), g("spiral"), g("columns")], color: [1, 0, 0], opacity: 60, width: 2, updateOnly: false });
        var first = gridLayers(comp);
        var sel = comp.selectedLayers.length === 1 && comp.selectedLayers[0].name === "S";
        var r2 = T.call("grids.apply", { grids: [g("golden")], color: [0, 1, 1], opacity: 100, width: 1, updateOnly: true });
        var second = gridLayers(comp);
        var r3 = T.call("grids.remove", {});
        return { r0: r0, r1: r1, r2: r2, r3: r3, none: none, first: first, second: second, gone: gridLayers(comp), sel: sel, n: comp.numLayers };
    };

    SAHAJ_CASES["lay.errors"] = function () {
        var comp = T.freshComp("LAY errors");
        solid(comp, "A", 100, 100);
        solid(comp, "B", 100, 100);
        T.deselectAll(comp);
        var e1 = T.call("layout.align", args({ to: "comp", x: "min", y: null, z: null, group: false, keys: "cti" }));
        pick(comp, ["A", "B"]);
        var e2 = T.call("layout.distribute", args({ axis: "x", mode: "auto", measure: "gaps", spacing: 0, keys: "cti" }));
        var e3 = T.call("layout.align", args({ to: "comp", x: null, y: null, z: null, group: false, keys: "cti" }));
        comp.layer("A").locked = true;
        comp.layer("B").locked = true;
        var e4 = T.call("layout.flip", args({ axis: "h", group: false }));
        return { e1: e1, e2: e2, e3: e3, e4: e4 };
    };
})();
