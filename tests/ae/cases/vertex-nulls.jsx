/* Vertex Nulls cases. See tests/ae/expect.mjs for the expected results.
 * The rig is checked against After Effects itself: a null moved far out must become the corner
 * of the layer's sourceRectAtTime (which applies the shape groups the way After Effects draws
 * them), and null positions are compared with toWorld() through an expression on a probe. */
(function () {
    var T = SahajT;
    var DOT = " · ";
    var POLY4 = [[0, 0], [100, -20], [140, 60], [40, 110]];
    var POLY5 = [[0, 0], [100, -20], [140, 60], [40, 110], [-30, 50]];

    function xf(l, m) {
        return l.property("ADBE Transform Group").property(m);
    }

    /** The Contents of the named groups, outermost first ([] is the layer's own Contents). */
    function items(l, groups) {
        var g = l.property("ADBE Root Vectors Group");
        for (var i = 0; i < groups.length; i++) { g = g.property(groups[i]).property("ADBE Vectors Group"); }
        return g;
    }

    function addGroup(l, groups, name) {
        items(l, groups).addProperty("ADBE Vector Group");
        var c = items(l, groups);
        c.property(c.numProperties).name = name;
    }

    function addPath(l, groups, name, verts) {
        items(l, groups).addProperty("ADBE Vector Shape - Group");
        var c = items(l, groups);
        var pg = c.property(c.numProperties);
        pg.name = name;
        var s = new Shape();
        s.vertices = verts;
        s.closed = true;
        items(l, groups).property(name).property("ADBE Vector Shape").setValue(s);
    }

    function addFill(l, groups) {
        items(l, groups).addProperty("ADBE Vector Graphic - Fill");
    }

    function pathOf(l, groups, name) {
        return items(l, groups).property(name || "Path 1").property("ADBE Vector Shape");
    }

    /** A shape layer with one group "Shape 1" holding one filled path "Path 1". */
    function poly(comp, name, verts) {
        var l = comp.layers.addShape();
        l.name = name;
        addGroup(l, [], "Shape 1");
        addPath(l, ["Shape 1"], "Path 1", verts);
        addFill(l, ["Shape 1"]);
        return comp.layer(name);
    }

    function groupXform(l, groups, o) {
        var g = l.property("ADBE Root Vectors Group");
        for (var i = 0; i < groups.length; i++) {
            g = g.property(groups[i]);
            if (i < groups.length - 1) { g = g.property("ADBE Vectors Group"); }
        }
        var tr = g.property("ADBE Vector Transform Group");
        tr.property("ADBE Vector Anchor").setValue(o.anchor);
        tr.property("ADBE Vector Position").setValue(o.position);
        tr.property("ADBE Vector Scale").setValue(o.scale);
        tr.property("ADBE Vector Skew").setValue(o.skew);
        tr.property("ADBE Vector Skew Axis").setValue(o.skewAxis);
        tr.property("ADBE Vector Rotation").setValue(o.rotation);
    }

    function verts(p, t) {
        return T.r(p.valueAtTime(t, false).vertices);
    }

    function pos(l) {
        return T.r(xf(l, "ADBE Position").value);
    }

    function nullNames(comp) {
        var o = [];
        for (var i = 1; i <= comp.numLayers; i++) { if (comp.layer(i).nullLayer) { o.push(comp.layer(i).name); } }
        return o;
    }

    function layerNames(comp) {
        var o = [];
        for (var i = 1; i <= comp.numLayers; i++) { o.push(comp.layer(i).name); }
        return o;
    }

    function countItems(name) {
        var n = 0;
        for (var i = 1; i <= app.project.numItems; i++) { if (app.project.item(i).name === name) { n++; } }
        return n;
    }

    function pick(comp, layer) {
        T.deselectAll(comp);
        layer.selected = true;
    }

    /** After Effects' world position of a layer-space point, through an expression. */
    function world(comp, expr) {
        var probe = comp.layer("Probe");
        var prop = probe.property("ADBE Effect Parade").property(1).property(1);
        prop.expression = "var p = " + expr + "; [p[0], p[1], p.length > 2 ? p[2] : 0]";
        var v = prop.valueAtTime(comp.time, false);
        return [T.r(v[0]), T.r(v[1]), T.r(v[2])];
    }

    SAHAJ_CASES["vn.basic"] = function () {
        var comp = T.freshComp("VN basic");
        var l = poly(comp, "Blob", POLY4);
        l.inPoint = 1;
        l.outPoint = 8;
        comp.time = 2;
        var path = pathOf(l, ["Shape 1"]);
        var before = verts(path, 2);
        pick(comp, l);
        var res = T.call("vertexNulls.create", { size: 30 });
        path = pathOf(comp.layer("Blob"), ["Shape 1"]);
        var after = verts(path, 2);
        var layers = [];
        for (var i = 1; i <= comp.numLayers; i++) {
            var x = comp.layer(i);
            layers.push({
                name: x.name, isNull: !!x.nullLayer, parent: x.parent ? x.parent.name : null, inPoint: T.r(x.inPoint), outPoint: T.r(x.outPoint),
                selected: x.selected, threeD: x.threeDLayer, pos: pos(x), anchor: T.r(xf(x, "ADBE Anchor Point").value), w: x.nullLayer ? x.source.width : null
            });
        }
        xf(comp.layer("Blob" + DOT + "Point 2"), "ADBE Position").setValue([300, 200]);
        var moved = verts(path, 2);
        return { res: res, before: before, after: after, layers: layers, expr: path.expression.split("\n")[0], moved: moved, solids: countItems("Vertex Null") };
    };

    SAHAJ_CASES["vn.groups"] = function () {
        var comp = T.freshComp("VN groups");
        var l = comp.layers.addShape();
        l.name = "Blob";
        addGroup(l, [], "Outer");
        addGroup(l, ["Outer"], "Inner");
        addPath(l, ["Outer", "Inner"], "Path 1", POLY5);
        addFill(l, ["Outer", "Inner"]);
        groupXform(l, ["Outer"], { anchor: [15, -10], position: [40, 25], scale: [120, 90], skew: 12, skewAxis: 30, rotation: 20 });
        groupXform(l, ["Outer", "Inner"], { anchor: [-5, 8], position: [-20, 10], scale: [80, 130], skew: -18, skewAxis: -45, rotation: -35 });
        xf(l, "ADBE Anchor Point").setValue([10, 20]);
        xf(l, "ADBE Scale").setValue([110, 95]);
        xf(l, "ADBE Rotate Z").setValue(15);
        comp.time = 1;
        var path = pathOf(l, ["Outer", "Inner"]);
        var before = verts(path, 1);
        // Select the path itself, the way a click on "Path 1" in the timeline does.
        T.deselectAll(comp);
        l.selected = true;
        items(l, ["Outer", "Inner"]).property("Path 1").selected = true;
        var res = T.call("vertexNulls.create", {});
        l = comp.layer("Blob");
        path = pathOf(l, ["Outer", "Inner"]);
        var after = verts(path, 1);
        // Pull each null far out: the shape's corner must land exactly on it.
        var reach = [];
        for (var k = 1; k <= 5; k++) {
            var n = comp.layer("Blob" + DOT + "Point " + k);
            var was = xf(n, "ADBE Position").value;
            xf(n, "ADBE Position").setValue([3000, 2500]);
            var r = l.sourceRectAtTime(1, false);
            reach.push(T.r([r.left + r.width, r.top + r.height]));
            xf(n, "ADBE Position").setValue(was);
        }
        return { res: res, before: before, after: after, reach: reach, nulls: nullNames(comp) };
    };

    SAHAJ_CASES["vn.mask3d"] = function () {
        var comp = T.freshComp("VN mask");
        var s = comp.layers.addSolid([0.5, 0.5, 0.5], "Card", 400, 300, 1);
        s.threeDLayer = true;
        xf(s, "ADBE Rotate Y").setValue(30);
        xf(s, "ADBE Rotate X").setValue(-20);
        xf(s, "ADBE Position").setValue([900, 500, 100]);
        s.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
        var shape = new Shape();
        shape.vertices = [[50, 40], [350, 60], [300, 260], [80, 240]];
        shape.closed = true;
        s = comp.layer("Card");
        s.property("ADBE Mask Parade").property(1).property("ADBE Mask Shape").setValue(shape);
        var probe = comp.layers.addNull();
        probe.name = "Probe";
        probe.property("ADBE Effect Parade").addProperty("ADBE Point3D Control");
        s = comp.layer("Card");
        var mask = s.property("ADBE Mask Parade").property(1).property("ADBE Mask Shape");
        var before = verts(mask, 0);
        pick(comp, s);
        var res = T.call("vertexNulls.create", {});
        s = comp.layer("Card");
        mask = s.property("ADBE Mask Parade").property(1).property("ADBE Mask Shape");
        var after = verts(mask, 0);
        var threeD = [];
        var worldNull = [];
        var worldPoint = [];
        for (var k = 1; k <= 4; k++) {
            var name = "Card" + DOT + "Point " + k;
            threeD.push(comp.layer(name).threeDLayer);
            worldNull.push(world(comp, 'thisComp.layer("' + name + '").toWorld(thisComp.layer("' + name + '").anchorPoint)'));
            worldPoint.push(world(comp, 'thisComp.layer("Card").toWorld([' + before[k - 1][0] + ", " + before[k - 1][1] + ", 0])"));
        }
        xf(comp.layer("Card" + DOT + "Point 3"), "ADBE Position").setValue([320, 280, 0]);
        var moved = verts(mask, 0);
        return { res: res, before: before, after: after, threeD: threeD, worldNull: worldNull, worldPoint: worldPoint, moved: moved };
    };

    SAHAJ_CASES["vn.skips"] = function () {
        var comp = T.freshComp("VN skips");
        var o = {};
        T.deselectAll(comp);
        o.e1 = T.call("vertexNulls.create", {});
        var rect = comp.layers.addShape();
        rect.name = "Rect";
        addGroup(rect, [], "Box");
        items(rect, ["Box"]).addProperty("ADBE Vector Shape - Rect");
        pick(comp, comp.layer("Rect"));
        o.e2 = T.call("vertexNulls.create", {});
        var ex = poly(comp, "Expr", [[0, 0], [50, 0], [50, 50]]);
        pathOf(ex, ["Shape 1"]).expression = "value";
        pick(comp, comp.layer("Expr"));
        o.e3 = T.call("vertexNulls.create", {});
        poly(comp, "Twice", [[0, 0], [50, 0], [50, 50]]);
        pick(comp, comp.layer("Twice"));
        o.ok1 = T.call("vertexNulls.create", {});
        pick(comp, comp.layer("Twice"));
        o.e4 = T.call("vertexNulls.create", {});
        comp.layers.addSolid([1, 1, 1], "Plain", 100, 100, 1);
        pick(comp, comp.layer("Plain"));
        o.e5 = T.call("vertexNulls.create", {});
        o.e6 = T.call("vertexNulls.release", {});
        var mixed = poly(comp, "Mixed", [[0, 0], [60, 0], [60, 60]]);
        mixed.property("ADBE Root Vectors Group").addProperty("ADBE Vector Shape - Rect");
        pick(comp, comp.layer("Mixed"));
        o.w1 = T.call("vertexNulls.create", {});
        return o;
    };

    SAHAJ_CASES["vn.names"] = function () {
        var comp = T.freshComp("VN names");
        var l = comp.layers.addShape();
        l.name = "Blob";
        addGroup(l, [], "Shape 1");
        addPath(l, ["Shape 1"], "Path 1", [[0, 0], [80, 0], [40, 60]]);
        addPath(l, ["Shape 1"], "Path 2", [[200, 0], [280, 0], [240, 60]]);
        addFill(l, ["Shape 1"]);
        // A layer that already has one of the names the first rig would use.
        comp.layers.addSolid([1, 1, 1], "Blob" + DOT + "Path 1" + DOT + "Point 2", 50, 50, 1);
        pick(comp, comp.layer("Blob"));
        var res = T.call("vertexNulls.create", {});
        var names = nullNames(comp);
        // Renaming a null with Sahaj's Rename keeps its point following it. (A script that sets
        // .name leaves expressions alone; Rename rewrites the references.)
        T.deselectAll(comp);
        comp.layer("Blob" + DOT + "Path 2" + DOT + "Point 1").selected = true;
        var rn = T.call("project.rename", { target: "layers", mode: "pattern", pattern: "Tip", find: "", replace: "", matchCase: false, regex: false, fixExpressions: true, dryRun: false });
        var p2 = pathOf(comp.layer("Blob"), ["Shape 1"], "Path 2");
        var renamed = p2.expression.indexOf('thisComp.layer("Tip")') >= 0;
        xf(comp.layer("Tip"), "ADBE Position").setValue([500, 400]);
        var tip = verts(p2, 0)[0];
        return { res: res, names: names, rn: rn, renamed: renamed, tip: tip };
    };

    SAHAJ_CASES["vn.select"] = function () {
        var comp = T.freshComp("VN select");
        var l = comp.layers.addShape();
        l.name = "Blob";
        addGroup(l, [], "Left");
        addPath(l, ["Left"], "Path 1", [[0, 0], [80, 0], [40, 60]]);
        addGroup(l, [], "Right");
        addPath(l, ["Right"], "Path 1", [[200, 0], [280, 0], [240, 60]]);
        // The Right group, and the Contents around it as After Effects lists it too.
        T.deselectAll(comp);
        l = comp.layer("Blob");
        l.selected = true;
        l.property("ADBE Root Vectors Group").selected = true;
        l.property("ADBE Root Vectors Group").property("Right").selected = true;
        var res = T.call("vertexNulls.create", {});
        l = comp.layer("Blob");
        return {
            res: res,
            names: nullNames(comp),
            left: pathOf(l, ["Left"]).expression,
            right: pathOf(l, ["Right"]).expression.split("\n")[0]
        };
    };

    SAHAJ_CASES["vn.release.static"] = function () {
        var comp = T.freshComp("VN release");
        var l = poly(comp, "Blob", POLY4);
        l.locked = true;
        pick(comp, comp.layer("Blob"));
        var c = T.call("vertexNulls.create", {});
        xf(comp.layer("Blob" + DOT + "Point 2"), "ADBE Position").setValue([300, 200]);
        var want = verts(pathOf(comp.layer("Blob"), ["Shape 1"]), 0);
        pick(comp, comp.layer("Blob"));
        var res = T.call("vertexNulls.release", {});
        var path = pathOf(comp.layer("Blob"), ["Shape 1"]);
        return {
            c: c, res: res, want: want, got: verts(path, 0), expr: path.expression, keys: path.numKeys,
            layers: layerNames(comp), solids: countItems("Vertex Null"), locked: comp.layer("Blob").locked
        };
    };

    SAHAJ_CASES["vn.release.anim"] = function () {
        var comp = T.freshComp("VN anim");
        var l = poly(comp, "Blob", POLY4);
        l.outPoint = 2;
        pick(comp, comp.layer("Blob"));
        var c = T.call("vertexNulls.create", {});
        var p = xf(comp.layer("Blob" + DOT + "Point 2"), "ADBE Position");
        var start = p.value;
        p.setValueAtTime(0, start);
        p.setValueAtTime(1, [start[0] + 200, start[1] + 100, 0]);
        var times = [0, 0.5, 1, 1.5, 59 / 30];
        var path = pathOf(comp.layer("Blob"), ["Shape 1"]);
        var want = [];
        for (var i = 0; i < times.length; i++) { want.push(verts(path, times[i])); }
        // Release from one of the nulls: the whole rig goes.
        pick(comp, comp.layer("Blob" + DOT + "Point 3"));
        var res = T.call("vertexNulls.release", {});
        path = pathOf(comp.layer("Blob"), ["Shape 1"]);
        var got = [];
        for (var k = 0; k < times.length; k++) { got.push(verts(path, times[k])); }
        return { c: c, res: res, times: times, want: want, got: got, keys: path.numKeys, expr: path.expression, layers: layerNames(comp) };
    };

    SAHAJ_CASES["vn.release.parent"] = function () {
        var comp = T.freshComp("VN parent");
        poly(comp, "Blob", POLY4);
        pick(comp, comp.layer("Blob"));
        var c = T.call("vertexNulls.create", {});
        var rider = comp.layers.addSolid([1, 0, 0], "Rider", 20, 20, 1);
        rider.parent = comp.layer("Blob" + DOT + "Point 2");
        pick(comp, comp.layer("Blob"));
        var res = T.call("vertexNulls.release", {});
        return { c: c, res: res, layers: layerNames(comp), riderParent: comp.layer("Rider").parent ? comp.layer("Rider").parent.name : null, solids: countItems("Vertex Null") };
    };

    SAHAJ_CASES["vn.keyed"] = function () {
        var comp = T.freshComp("VN keyed");
        var l = poly(comp, "Blob", POLY4);
        var path = pathOf(l, ["Shape 1"]);
        var a = new Shape();
        a.vertices = POLY4;
        a.closed = true;
        var b = new Shape();
        b.vertices = [[10, 10], [120, -10], [150, 80], [30, 130]];
        b.inTangents = [[0, 0], [-20, 0], [0, -20], [20, 0]];
        b.outTangents = [[0, 0], [20, 0], [0, 20], [-20, 0]];
        b.closed = true;
        path.setValueAtTime(0, a);
        path.setValueAtTime(1, b);
        comp.time = 0.5;
        pick(comp, comp.layer("Blob"));
        var c = T.call("vertexNulls.create", {});
        var nullPos = [];
        for (var k = 1; k <= 4; k++) { nullPos.push(pos(comp.layer("Blob" + DOT + "Point " + k))); }
        pick(comp, comp.layer("Blob"));
        var res = T.call("vertexNulls.release", {});
        path = pathOf(comp.layer("Blob"), ["Shape 1"]);
        var keyTimes = [];
        var keyVerts = [];
        for (var i = 1; i <= path.numKeys; i++) {
            keyTimes.push(T.r(path.keyTime(i)));
            keyVerts.push(T.r(path.keyValue(i).vertices));
        }
        return { c: c, res: res, nullPos: nullPos, keys: path.numKeys, keyTimes: keyTimes, keyVerts: keyVerts, expr: path.expression, tangents: T.r(path.keyValue(2).outTangents) };
    };
})();
