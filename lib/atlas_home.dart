import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'atlas_library.dart';
import 'china_map.dart';
import 'home_rivers.dart';

enum _Layer {
  terrain('立体地形'),
  regions('行政区划'),
  rivers('河流山脉');

  const _Layer(this.label);
  final String label;
}

TextStyle _type(
  double size, {
  FontWeight weight = FontWeight.w500,
  Color color = pine,
  double height = 1.2,
}) =>
    TextStyle(fontSize: size, fontWeight: weight, color: color, height: height);

class AtlasHome extends StatefulWidget {
  const AtlasHome({
    super.key,
    required this.latest,
    required this.panel,
    required this.open,
    required this.library,
  });
  final AtlasEntry? latest;
  final LibraryView? panel;
  final ValueChanged<AtlasEntry> open;
  final ValueChanged<LibraryView> library;

  @override
  State<AtlasHome> createState() => _AtlasHomeState();
}

class _AtlasHomeState extends State<AtlasHome> {
  final map = TransformationController();
  _Layer layer = _Layer.terrain;

  @override
  void dispose() {
    map.dispose();
    super.dispose();
  }

  void reset() => map.value = Matrix4.identity();

  void zoom(double by, Size size) {
    final current = map.value.getMaxScaleOnAxis();
    final next = (current * by).clamp(1.0, 3.0);
    if (next == 1) {
      reset();
      return;
    }
    final center = map.toScene(size.center(Offset.zero));
    final dx = (size.width / 2 - center.dx * next).clamp(
      size.width * (1 - next),
      0.0,
    );
    final dy = (size.height / 2 - center.dy * next).clamp(
      size.height * (1 - next),
      0.0,
    );
    map.value = Matrix4.diagonal3Values(next, next, 1)
      ..setTranslationRaw(dx, dy, 0);
  }

  void selectLayer(_Layer value) {
    if (value == layer) return;
    setState(() => layer = value);
    reset();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, bounds) {
            final w = bounds.maxWidth;
            final textScale = MediaQuery.textScalerOf(context).scale(18) / 18;
            final compact =
                w < 900 || (textScale > 1.15 && w < 1100) || textScale > 1.35;
            final s = (w / 1586).clamp(.60, 1.38);
            final headerH = compact ? 66.0 : math.max(58.0, 74 * s);
            final discoveryH = 258 * s;
            final heroH = (bounds.maxHeight - headerH - discoveryH).clamp(
              w * .38,
              w * .57,
            );
            return Column(
              children: [
                SizedBox(height: headerH, child: _header(compact, s)),
                Expanded(
                  child: SingleChildScrollView(
                    child: Column(
                      children: [
                        if (compact) ...[
                          SizedBox(
                            height: w * .65 + 60,
                            child: _hero(w, w * .65 + 60, 1, true),
                          ),
                          Padding(
                            padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
                            child: _moduleList(.85, compact: true),
                          ),
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 20),
                            child: _resume(.85),
                          ),
                        ] else
                          SizedBox(
                            height: heroH,
                            child: _hero(w, heroH, s, false),
                          ),
                        _discover(compact ? .9 : s, compact),
                      ],
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _header(bool compact, double s) {
    final desktop = !compact;
    return DecoratedBox(
      decoration: const BoxDecoration(
        color: Color(0xfff8f6eb),
        border: Border(bottom: BorderSide(color: lineColor)),
      ),
      child: Padding(
        padding: EdgeInsets.symmetric(horizontal: compact ? 12 : 50 * s),
        child: Row(
          children: [
            Container(
              width: compact ? 38 : 46 * s,
              height: compact ? 38 : 46 * s,
              decoration: BoxDecoration(
                color: pine,
                borderRadius: BorderRadius.circular(11 * s),
              ),
              child: Icon(
                Icons.landscape_outlined,
                color: Colors.white,
                size: compact ? 29 : 33 * s,
              ),
            ),
            SizedBox(width: 13 * s),
            Flexible(
              flex: compact ? 1 : 0,
              child: Text(
                '中国地理大百科',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: _type(compact ? 20 : 29 * s, weight: FontWeight.w800),
              ),
            ),
            if (desktop) ...[
              SizedBox(width: 54 * s),
              Container(width: 1, height: 30 * s, color: lineColor),
              SizedBox(width: 32 * s),
              _navTab('探索首页', widget.panel == null, () {
                selectLayer(_Layer.terrain);
                reset();
              }, s),
              _navTab(
                '地理专题',
                widget.panel == LibraryView.topics,
                () => widget.library(LibraryView.topics),
                s,
              ),
              _navTab(
                '我的足迹',
                widget.panel == LibraryView.recent,
                () => widget.library(LibraryView.recent),
                s,
              ),
              const Spacer(),
              SizedBox(
                width: 340 * s,
                height: math.max(40, 44 * s),
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: pine,
                    backgroundColor: paper,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14 * s),
                    ),
                    side: const BorderSide(color: Color(0xffa8bdab)),
                  ),
                  onPressed: () => widget.library(LibraryView.search),
                  child: Row(
                    children: [
                      Icon(Icons.search, size: 24 * s),
                      SizedBox(width: 14 * s),
                      Flexible(
                        child: Text(
                          '搜索山川、河流或城市',
                          overflow: TextOverflow.ellipsis,
                          style: _type(19 * s, color: secondaryInk),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              SizedBox(width: 19 * s),
            ] else ...[
              const Spacer(),
              IconButton(
                tooltip: '搜索',
                onPressed: () => widget.library(LibraryView.search),
                icon: const Icon(Icons.search),
              ),
            ],
            IconButton(
              tooltip: '我的收藏',
              onPressed: () => widget.library(LibraryView.saved),
              icon: Icon(
                Icons.bookmark_border_rounded,
                size: desktop ? 32 * s : 24,
                color: pine,
              ),
            ),
            if (compact)
              PopupMenuButton<LibraryView>(
                tooltip: '更多栏目',
                icon: const Icon(Icons.menu),
                onSelected: widget.library,
                itemBuilder: (_) => [
                  for (final v in [LibraryView.topics, LibraryView.recent])
                    PopupMenuItem(value: v, child: Text(v.label)),
                ],
              )
            else
              Padding(
                padding: EdgeInsets.only(left: 14 * s),
                child: Tooltip(
                  message: '关于这本图册',
                  child: IconButton(
                    onPressed: _about,
                    icon: Container(
                      width: 42 * s,
                      height: 42 * s,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: const Color(0xffd8e6ce),
                        border: Border.all(color: lineColor),
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: FittedBox(
                        fit: BoxFit.cover,
                        child: Icon(
                          Icons.landscape,
                          color: const Color(0xff558360),
                          size: 38 * s,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _navTab(String label, bool active, VoidCallback action, double s) {
    return Padding(
      padding: EdgeInsets.symmetric(horizontal: 6 * s),
      child: InkWell(
        onTap: action,
        borderRadius: BorderRadius.circular(8),
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: 20 * s),
          child: SizedBox(
            height: double.infinity,
            child: Stack(
              alignment: Alignment.center,
              children: [
                Text(
                  label,
                  style: _type(
                    23 * s,
                    weight: active ? FontWeight.w800 : FontWeight.w500,
                    color: active ? pine : const Color(0xff29362e),
                  ),
                ),
                if (active)
                  Positioned(
                    bottom: 8 * s,
                    child: Container(
                      width: 76 * s,
                      height: 4 * s,
                      decoration: BoxDecoration(
                        color: pine,
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _about() => showDialog<void>(
    context: context,
    builder: (ctx) => AlertDialog(
      backgroundColor: paper,
      title: const Text('中国地理大百科'),
      content: const Text('在《中国山河》里俯瞰山川，在《中国地图》里查找省份和城市。收藏和浏览足迹保存在这台设备上。'),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(ctx),
          child: const Text('回到图册'),
        ),
      ],
    ),
  );

  Widget _hero(double w, double h, double s, bool compact) {
    final mapX = compact ? 0.0 : w * .328;
    final scene = Size(w - mapX, h);
    // The map portion and the paper intro are drawn from the same panorama.
    final artW = compact ? w / .672 : w;
    final crop = compact ? artW * .328 : mapX;
    final artTop = compact ? 40.0 : 0.0;
    return Stack(
      clipBehavior: Clip.hardEdge,
      children: [
        const Positioned.fill(child: ColoredBox(color: paper)),
        if (!compact)
          Positioned(
            left: 0,
            width: mapX + .5,
            top: 0,
            bottom: 0,
            child: ClipRect(
              child: OverflowBox(
                alignment: Alignment.centerLeft,
                minWidth: w,
                maxWidth: w,
                child: Image.asset(
                  'assets/home/hero-relief.webp',
                  width: w,
                  height: h,
                  fit: BoxFit.fill,
                  excludeFromSemantics: true,
                ),
              ),
            ),
          ),
        Positioned(
          left: mapX,
          right: 0,
          top: 0,
          bottom: 0,
          child: ClipRect(
            child: InteractiveViewer(
              key: const ValueKey('home-map'),
              transformationController: map,
              minScale: 1,
              maxScale: 3,
              child: layer == _Layer.regions
                  ? ColoredBox(
                      color: const Color(0xffe0eee7),
                      child: Padding(
                        padding: EdgeInsets.fromLTRB(
                          12 * s,
                          58 * s,
                          26 * s,
                          12 * s,
                        ),
                        child: ChinaMapPreview(
                          onSelect: (name) {
                            final item = entryByKey['area-$name'];
                            if (item != null) widget.open(item);
                          },
                        ),
                      ),
                    )
                  : Stack(
                      children: [
                        Positioned(
                          top: artTop,
                          bottom: 0,
                          left: -crop,
                          width: artW,
                          child: Image.asset(
                            'assets/home/hero-relief.webp',
                            fit: BoxFit.fill,
                            excludeFromSemantics: true,
                          ),
                        ),
                        if (layer == _Layer.rivers)
                          Positioned(
                            top: artTop,
                            bottom: 0,
                            left: -crop,
                            width: artW,
                            child: const HomeRiversOverlay(),
                          ),
                        Positioned.fill(
                          child: Semantics(
                            button: true,
                            label: '打开中国山河全国地图',
                            child: GestureDetector(
                              behavior: HitTestBehavior.opaque,
                              onTap: () => widget.open(terrain),
                            ),
                          ),
                        ),
                        for (final pin in _mapPins(layer))
                          _mapPin(pin, artW, crop, artTop, h, s, compact),
                      ],
                    ),
            ),
          ),
        ),
        if (!compact) ...[
          Positioned(
            left: 60 * s,
            top: h * .045,
            width: w * .305,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(
                      '山河之间，发现新知',
                      style: _type(
                        20 * s,
                        weight: FontWeight.w700,
                        color: const Color(0xff356a42),
                      ),
                    ),
                    SizedBox(width: 12 * s),
                    Container(
                      width: 60 * s,
                      height: 1,
                      color: const Color(0xff669478),
                    ),
                  ],
                ),
                SizedBox(height: 15 * s),
                FittedBox(
                  alignment: Alignment.centerLeft,
                  fit: BoxFit.scaleDown,
                  child: Text(
                    '打开地图\n发现中国之美',
                    style: _type(58 * s, height: 1.12, weight: FontWeight.w900),
                  ),
                ),
                SizedBox(height: 12 * s),
                Text(
                  '循着山脉与河流，读懂辽阔大地',
                  style: _type(23 * s, color: secondaryInk),
                ),
              ],
            ),
          ),
          Positioned(
            left: 48 * s,
            top: h * .399,
            width: w * .287,
            height: h * .397,
            child: _moduleList(s),
          ),
          Positioned(
            left: 50 * s,
            bottom: h * .05,
            width: w * .285,
            height: h * .12,
            child: _resume(s),
          ),
        ],
        Positioned(
          left: compact ? 14 : w * .343,
          top: compact ? 4 : 20 * s,
          child: _switcher(s, compact),
        ),
        Positioned(
          top: compact ? 58 : h * .064,
          right: compact ? 9 : 46 * s,
          child: Column(
            children: [
              _mapControl('恢复全国视野', _Compass(s: s), reset, s),
              SizedBox(height: 18 * s),
              _controlShell(
                Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    _zoomButton('放大地图', Icons.add, () => zoom(1.4, scene), s),
                    Container(width: 26 * s, height: 1, color: lineColor),
                    _zoomButton(
                      '缩小地图',
                      Icons.remove,
                      () => zoom(1 / 1.4, scene),
                      s,
                    ),
                  ],
                ),
                s,
              ),
            ],
          ),
        ),
        if (layer != _Layer.regions)
          Positioned(
            right: compact ? 10 : 43 * s,
            bottom: compact ? 6 : h * .065,
            child: _Inset(
              s: compact ? .58 : s,
              onTap: () => widget.open(entryByKey['southsea']!),
            ),
          ),
        if (!compact)
          Positioned(
            left: w * .35,
            bottom: h * .054,
            child: IgnorePointer(
              child: Row(
                children: [
                  Icon(Icons.touch_app_outlined, size: 27 * s, color: pine),
                  SizedBox(width: 9 * s),
                  Text(
                    layer == _Layer.regions ? '点击省份，查看行政区划' : '点击地图，探索更多地理故事',
                    style: _type(17 * s),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }

  Iterable<(String, double, double, AtlasEntry)> _mapPins(_Layer mode) sync* {
    if (mode == _Layer.terrain) {
      yield ('青藏高原', .498, .398, plateau);
    } else {
      yield ('喜马拉雅山脉', .412, .492, himalaya);
      yield ('青海湖', .614, .320, entryByKey['qinghai']!);
    }
    yield ('黄河', .711, .254, yellow);
    yield ('长江', .790, .483, entryByKey['middle']!);
  }

  Widget _mapPin(
    (String, double, double, AtlasEntry) pin,
    double artW,
    double crop,
    double artTop,
    double h,
    double s,
    bool compact,
  ) {
    final (title, x, y, entry) = pin;
    final isWater = title == '长江' || title == '黄河' || title == '青海湖';
    final outlined = layer == _Layer.rivers;
    final scale = compact ? .74 : s;
    final size = 22 * scale;
    final wide = math.max(48.0, (title.length + 1.1) * size);
    return Positioned(
      left: x * artW - crop - wide / 2,
      top: artTop + y * (h - artTop) - 24,
      width: wide,
      height: 48,
      child: Center(
        child: Semantics(
          button: true,
          child: InkWell(
            onTap: () => widget.open(entry),
            borderRadius: BorderRadius.circular(16),
            child: Container(
              alignment: Alignment.center,
              height: 48,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: outlined
                      ? const Color(0xeef9f9e8)
                      : Colors.transparent,
                  borderRadius: BorderRadius.circular(16),
                  border: outlined ? Border.all(color: lineColor) : null,
                ),
                child: Padding(
                  padding: EdgeInsets.symmetric(
                    horizontal: outlined ? 5 * scale : 0,
                    vertical: outlined ? 3 : 0,
                  ),
                  child: Text(
                    title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style:
                        _type(
                          size,
                          weight: FontWeight.w800,
                          color: outlined && isWater
                              ? const Color(0xff145f77)
                              : pine,
                        ).copyWith(
                          letterSpacing: 1,
                          shadows: const [
                            Shadow(color: Colors.white, blurRadius: 3),
                            Shadow(color: Colors.white, blurRadius: 4),
                          ],
                        ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _switcher(double s, bool compact) => Container(
    padding: const EdgeInsets.all(2),
    decoration: BoxDecoration(
      color: const Color(0xf4eef1e4),
      borderRadius: BorderRadius.circular(30),
      border: Border.all(color: const Color(0xffacbda8)),
      boxShadow: const [
        BoxShadow(
          color: Color(0x180f4836),
          blurRadius: 4,
          offset: Offset(0, 2),
        ),
      ],
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (final value in _Layer.values)
          Semantics(
            selected: value == layer,
            button: true,
            child: InkWell(
              onTap: () => selectLayer(value),
              borderRadius: BorderRadius.circular(26),
              child: Container(
                width: compact ? 86 : 134 * s,
                height: math.max(34.0, 35 * s),
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: layer == value
                      ? const Color(0xff155a43)
                      : Colors.transparent,
                  borderRadius: BorderRadius.circular(24),
                ),
                child: Text(
                  value.label,
                  style: _type(
                    compact ? 15 : 20 * s,
                    color: layer == value ? Colors.white : pine,
                    weight: layer == value ? FontWeight.w700 : FontWeight.w500,
                  ),
                ),
              ),
            ),
          ),
      ],
    ),
  );

  Widget _controlShell(Widget child, double s) => DecoratedBox(
    decoration: BoxDecoration(
      color: const Color(0xfffbfaf1),
      borderRadius: BorderRadius.circular(34 * s),
      border: Border.all(color: lineColor),
      boxShadow: const [
        BoxShadow(
          color: Color(0x280f4836),
          blurRadius: 6,
          offset: Offset(0, 3),
        ),
      ],
    ),
    child: child,
  );

  Widget _mapControl(
    String title,
    Widget icon,
    VoidCallback action,
    double s,
  ) => _controlShell(
    IconButton(
      tooltip: title,
      onPressed: action,
      icon: icon,
      constraints: BoxConstraints.tightFor(
        width: math.max(44, 58 * s),
        height: math.max(44, 58 * s),
      ),
      padding: EdgeInsets.zero,
    ),
    s,
  );

  Widget _zoomButton(
    String label,
    IconData icon,
    VoidCallback action,
    double s,
  ) => IconButton(
    tooltip: label,
    onPressed: action,
    icon: Icon(icon, size: 28 * s, color: pine),
    padding: EdgeInsets.zero,
    constraints: BoxConstraints.tightFor(
      width: math.max(42, 49 * s),
      height: math.max(42, 49 * s),
    ),
  );

  Widget _moduleList(double s, {bool compact = false}) {
    final cards = [
      for (final (entry, art) in [
        (terrain, 'module-terrain'),
        (regions, 'module-map'),
      ])
        _ArtCard(
          asset: art,
          onTap: () => widget.open(entry),
          label: entry.title,
          child: Padding(
            padding: EdgeInsets.only(left: 30 * s, right: 15 * s),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        entry.title,
                        style: _type(37 * s, weight: FontWeight.w800),
                      ),
                      SizedBox(height: 6 * s),
                      Text(
                        entry.detail,
                        style: _type(21 * s, color: secondaryInk),
                      ),
                    ],
                  ),
                ),
                _Arrow(s: s),
              ],
            ),
          ),
        ),
    ];
    if (compact) {
      return Column(
        children: [
          for (final card in cards)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: SizedBox(
                height:
                    93 *
                    math.max(
                      1,
                      MediaQuery.textScalerOf(context).scale(18) / 18,
                    ),
                child: card,
              ),
            ),
        ],
      );
    }
    return Column(
      children: [
        Expanded(child: cards.first),
        SizedBox(height: 10 * s),
        Expanded(child: cards.last),
      ],
    );
  }

  Widget _resume(double s) {
    final latest = widget.latest;
    return _ArtCard(
      onTap: () => widget.open(latest ?? yangtze),
      label: latest == null ? '从长江出发' : '继续探索',
      child: Padding(
        padding: EdgeInsets.symmetric(horizontal: 20 * s, vertical: 5 * s),
        child: Row(
          children: [
            Icon(
              Icons.menu_book_rounded,
              size: 38 * s,
              color: const Color(0xff337558),
            ),
            SizedBox(width: 18 * s),
            Expanded(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    latest == null ? '开始探索' : '继续探索',
                    style: _type(21 * s, weight: FontWeight.w800),
                  ),
                  Text(
                    latest?.title ?? '从长江流域出发',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: _type(19 * s, color: secondaryInk),
                  ),
                ],
              ),
            ),
            Container(width: 58 * s, height: 2, color: const Color(0xffb7c9aa)),
            SizedBox(width: 16 * s),
            Icon(Icons.chevron_right, color: pine, size: 30 * s),
          ],
        ),
      ),
    );
  }

  Widget _discover(double s, bool compact) {
    const data = [
      (yangtze, 'story-yangtze', '精选专题', '从雪山之源，到江海交汇'),
      (plateau, 'story-plateau', '地理图鉴', '探索高原上的山川与湖泊'),
      (relief, 'story-landforms', '地貌观察', '看看山脉、盆地和平原'),
    ];
    final cards = [
      for (final (entry, art, tag, sub) in data)
        _ArtCard(
          asset: art,
          onTap: () => widget.open(entry),
          label: entry.title,
          child: Padding(
            padding: EdgeInsets.fromLTRB(24 * s, 14 * s, 14 * s, 14 * s),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        tag,
                        style: _type(
                          19 * s,
                          weight: FontWeight.w700,
                          color: const Color(0xff32623b),
                        ),
                      ),
                      SizedBox(height: 8 * s),
                      Text(
                        entry.title,
                        style: _type(
                          29 * s,
                          weight: FontWeight.w800,
                          color: const Color(0xff1b2e23),
                        ),
                      ),
                      SizedBox(height: 8 * s),
                      Text(sub, style: _type(18 * s, color: secondaryInk)),
                    ],
                  ),
                ),
                Align(
                  alignment: const Alignment(0, .65),
                  child: _Arrow(s: s * .9),
                ),
              ],
            ),
          ),
        ),
    ];
    return Container(
      decoration: const BoxDecoration(
        color: Color(0xfffaf8ed),
        border: Border(top: BorderSide(color: lineColor)),
      ),
      padding: EdgeInsets.fromLTRB(34 * s, 4 * s, 34 * s, 27 * s),
      child: Column(
        children: [
          SizedBox(
            height: 63 * s,
            child: Row(
              children: [
                SizedBox(width: 13 * s),
                Text('发现更多', style: _type(32 * s, weight: FontWeight.w800)),
                SizedBox(width: 20 * s),
                const Expanded(child: Divider(color: lineColor)),
                TextButton(
                  onPressed: () => widget.library(LibraryView.topics),
                  child: Text(
                    '查看全部 →',
                    style: _type(19 * s, weight: FontWeight.w700),
                  ),
                ),
              ],
            ),
          ),
          if (compact) ...[
            for (final card in cards)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: SizedBox(
                  height:
                      120 *
                      math.max(
                        1,
                        MediaQuery.textScalerOf(context).scale(18) / 18,
                      ),
                  child: card,
                ),
              ),
          ] else
            SizedBox(
              height: 163 * s,
              child: Row(
                children: [
                  for (final (index, card) in cards.indexed) ...[
                    if (index > 0) SizedBox(width: 22 * s),
                    Expanded(child: card),
                  ],
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _Arrow extends StatelessWidget {
  const _Arrow({required this.s});
  final double s;
  @override
  Widget build(BuildContext context) => Container(
    width: 36 * s,
    height: 36 * s,
    decoration: BoxDecoration(
      color: const Color(0xfffcfbef),
      shape: BoxShape.circle,
      border: Border.all(color: lineColor),
    ),
    child: Icon(Icons.chevron_right_rounded, color: pine, size: 27 * s),
  );
}

class _ArtCard extends StatelessWidget {
  const _ArtCard({
    required this.child,
    required this.onTap,
    required this.label,
    this.asset,
  });
  final Widget child;
  final VoidCallback onTap;
  final String label;
  final String? asset;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: label,
    excludeSemantics: true,
    onTap: onTap,
    child: Material(
      color: const Color(0xfff3f4e7),
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        side: const BorderSide(color: Color(0xffb8cbb0)),
        borderRadius: BorderRadius.circular(17),
      ),
      child: InkWell(
        onTap: onTap,
        child: Ink(
          decoration: BoxDecoration(
            image: asset == null
                ? null
                : DecorationImage(
                    image: AssetImage('assets/home/$asset.webp'),
                    fit: BoxFit.fill,
                  ),
          ),
          child: child,
        ),
      ),
    ),
  );
}

class _Compass extends StatelessWidget {
  const _Compass({required this.s});
  final double s;
  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      Text('北', style: _type(math.max(10, 13 * s), weight: FontWeight.w700)),
      SizedBox(
        width: 11 * s,
        height: 23 * s,
        child: CustomPaint(painter: _Needle()),
      ),
    ],
  );
}

class _Needle extends CustomPainter {
  @override
  void paint(Canvas c, Size s) {
    final mid = s.height * .54;
    c.drawPath(
      Path()
        ..moveTo(s.width / 2, 0)
        ..lineTo(s.width, mid)
        ..lineTo(0, mid)
        ..close(),
      Paint()..color = const Color(0xffe75a38),
    );
    c.drawPath(
      Path()
        ..moveTo(0, mid)
        ..lineTo(s.width, mid)
        ..lineTo(s.width / 2, s.height)
        ..close(),
      Paint()..color = pine,
    );
  }

  @override
  bool shouldRepaint(_Needle _) => false;
}

class _Inset extends StatelessWidget {
  const _Inset({required this.s, required this.onTap});
  final double s;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Material(
    color: paper,
    elevation: 2,
    clipBehavior: Clip.antiAlias,
    shape: RoundedRectangleBorder(
      side: const BorderSide(color: lineColor),
      borderRadius: BorderRadius.circular(15 * s),
    ),
    child: InkWell(
      onTap: onTap,
      child: Padding(
        padding: EdgeInsets.all(4 * s),
        child: Column(
          children: [
            Image.asset(
              'assets/home/inset.webp',
              width: 94 * s,
              height: 107 * s,
              fit: BoxFit.contain,
              excludeFromSemantics: true,
            ),
            Padding(
              padding: EdgeInsets.symmetric(vertical: 3 * s),
              child: Text(
                '南海诸岛',
                style: _type(15 * s, weight: FontWeight.w600),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}
