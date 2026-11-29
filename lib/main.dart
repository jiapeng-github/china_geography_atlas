import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'atlas_map.dart';
import 'map_art.dart';
import 'places.dart';

void main() => runApp(const ChinaGeographyAtlas());

class ChinaGeographyAtlas extends StatelessWidget {
  const ChinaGeographyAtlas({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: '中国地理大百科',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xff26738b)),
      scaffoldBackgroundColor: const Color(0xfff0f7ec),
      textTheme: const TextTheme(bodyMedium: TextStyle(color: ink)),
    ),
    home: const Atlas(),
  );
}

class Atlas extends StatefulWidget {
  const Atlas({super.key});
  @override
  State<Atlas> createState() => _AtlasState();
}

class _AtlasState extends State<Atlas> {
  Place current = Place.china;
  Place? highlight;
  Timer? timer;
  final matrices = {
    for (final p in Place.values) p: TransformationController(),
  };
  final scroll = {
    for (final p in Place.values) p: ScrollController(keepScrollOffset: false),
  };
  final positions = <Place, double>{};
  final scaffold = GlobalKey<ScaffoldState>();
  void visit(Place target, {bool returning = false}) {
    if (current == target) return;
    final previous = current;
    if (scroll[current]!.hasClients) {
      positions[current] = scroll[current]!.offset;
    }
    final isAncestor = previous.path.contains(target);
    if (!isAncestor) {
      matrices[target]!.value = Matrix4.identity();
      positions[target] = 0;
      for (final ancestor in target.path.where(
        (p) => !previous.path.contains(p),
      )) {
        matrices[ancestor]!.value = Matrix4.identity();
        positions[ancestor] = 0;
      }
    }
    timer?.cancel();
    setState(() {
      current = target;
      highlight = isAncestor && previous.path.length > target.path.length
          ? previous.path[target.path.length]
          : null;
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && current == target && scroll[target]!.hasClients) {
        final c = scroll[target]!;
        c.jumpTo(
          (positions[target] ?? 0).clamp(0.0, c.position.maxScrollExtent),
        );
      }
    });
    if (highlight != null) {
      timer = Timer(const Duration(milliseconds: 1100), () {
        if (mounted) setState(() => highlight = null);
      });
    }
  }

  void back() {
    final path = current.path;
    if (path.length > 1) visit(path[path.length - 2], returning: true);
  }

  @override
  void dispose() {
    timer?.cancel();
    for (final c in matrices.values) {
      c.dispose();
    }
    for (final c in scroll.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> sources() async {
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('资料出处'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('省市边界取自 DataV.GeoAtlas。河流、老城街区和建筑为教学示意，立体插画用于认识景观。'),
              for (final (label, url) in [
                (
                  '行政区边界 · DataV',
                  'https://datav.aliyun.com/portal/school/atlas/area_selector',
                ),
                ('中国地图 · 外交部', 'https://www.mfa.gov.cn/ziliao_674904/zgdt/'),
                ('城市资料 · 南京市人民政府', 'https://www.nanjing.gov.cn/'),
              ])
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(label),
                  trailing: const Icon(Icons.open_in_new),
                  onTap: () async {
                    try {
                      await const MethodChannel('familyatlas/sources')
                          .invokeMethod<void>('open', url);
                    } on PlatformException {
                      if (mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('暂时无法打开，请检查网络后再试。')),
                        );
                      }
                    }
                  },
                ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('关闭'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final p = current;
    return PopScope(
      canPop:
          p == Place.china || (scaffold.currentState?.isEndDrawerOpen ?? false),
      onPopInvokedWithResult: (popped, _) {
        if (!popped && !(scaffold.currentState?.isEndDrawerOpen ?? false)) {
          back();
        }
      },
      child: Scaffold(
        key: scaffold,
        onEndDrawerChanged: (_) => setState(() {}),
        endDrawer: Drawer(
          backgroundColor: cream,
          child: SafeArea(
            child: ListView(
              children: [
                ListTile(
                  title: const Text(
                    '浏览目录',
                    style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold),
                  ),
                  trailing: IconButton(
                    tooltip: '关闭目录',
                    onPressed: () => scaffold.currentState!.closeEndDrawer(),
                    icon: const Icon(Icons.close),
                  ),
                ),
                for (final item in Place.values)
                  ListTile(
                    key: ValueKey('toc-${item.name}'),
                    selected: item == p,
                    selectedTileColor: const Color(0xffffecad),
                    contentPadding: EdgeInsets.only(
                      left: 20 + 13.0 * (item.path.length - 1),
                      right: 12,
                    ),
                    leading: Icon(
                      item.landmark ? Icons.place_outlined : Icons.map_outlined,
                    ),
                    title: Text(item.title),
                    onTap: () {
                      scaffold.currentState!.closeEndDrawer();
                      visit(item);
                    },
                  ),
                const Divider(),
                ListTile(
                  leading: const Icon(Icons.info_outline),
                  title: const Text('资料出处'),
                  onTap: () {
                    scaffold.currentState!.closeEndDrawer();
                    sources();
                  },
                ),
              ],
            ),
          ),
        ),
        body: SafeArea(
          child: LayoutBuilder(
            builder: (context, screen) {
              final wide =
                  screen.maxWidth >= 760 && screen.maxWidth > screen.maxHeight;
              final map = MapPanel(
                key: ValueKey(p),
                place: p,
                open: visit,
                controller: matrices[p]!,
                highlight: highlight,
              );
              final reader = Reader(
                key: ValueKey('reader-${p.name}'),
                place: p,
                controller: scroll[p]!,
                open: visit,
                back: back,
                highlight: highlight,
              );
              return Column(
                children: [
                  ColoredBox(
                    color: cream,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 4,
                      ),
                      child: Row(
                        children: [
                          if (p != Place.china)
                            IconButton(
                              onPressed: back,
                              tooltip: '返回上一级',
                              icon: const Icon(Icons.arrow_back),
                            ),
                          if (wide || p == Place.china)
                            const Icon(
                              Icons.explore,
                              color: Color(0xff297786),
                              size: 32,
                            ),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Text(
                              '中国地理大百科',
                              style: TextStyle(
                                fontSize: wide ? 23 : 17,
                                fontWeight: FontWeight.w800,
                                color: ink,
                              ),
                            ),
                          ),
                          if (wide)
                            Expanded(
                              child: SingleChildScrollView(
                                scrollDirection: Axis.horizontal,
                                reverse: true,
                                child: Row(
                                  children: [
                                    for (final ancestor in p.path) ...[
                                      if (ancestor != p.path.first)
                                        const Text('›'),
                                      TextButton(
                                        onPressed: () => visit(ancestor),
                                        child: Text(ancestor.title),
                                      ),
                                    ],
                                  ],
                                ),
                              ),
                            ),
                          TextButton.icon(
                            onPressed: () =>
                                scaffold.currentState!.openEndDrawer(),
                            icon: const Icon(Icons.menu_book_rounded),
                            label: const Text('目录'),
                          ),
                        ],
                      ),
                    ),
                  ),
                  Expanded(
                    child: Padding(
                      padding: EdgeInsets.all(wide ? 16 : 8),
                      child: TweenAnimationBuilder<double>(
                        key: ValueKey('spread-${p.name}'),
                        duration: Duration(
                          milliseconds: MediaQuery.disableAnimationsOf(context)
                              ? 0
                              : 230,
                        ),
                        tween: Tween(begin: 0, end: 1),
                        curve: Curves.easeOutCubic,
                        builder: (context, value, child) => Opacity(
                          opacity: 0.55 + 0.45 * value,
                          child: Transform.translate(
                            offset: Offset(0, 8 * (1 - value)),
                            child: child,
                          ),
                        ),
                        child: wide
                            ? Row(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Expanded(flex: 62, child: map),
                                  const SizedBox(width: 14),
                                  Expanded(flex: 38, child: reader),
                                ],
                              )
                            : Column(
                                children: [
                                  Expanded(flex: 44, child: map),
                                  const SizedBox(height: 8),
                                  Expanded(flex: 56, child: reader),
                                ],
                              ),
                      ),
                    ),
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

class MapPanel extends StatelessWidget {
  const MapPanel({
    super.key,
    required this.place,
    required this.open,
    required this.controller,
    this.highlight,
  });
  final Place place;
  final ValueChanged<Place> open;
  final TransformationController controller;
  final Place? highlight;
  @override
  Widget build(BuildContext context) => Container(
    clipBehavior: Clip.antiAlias,
    decoration: BoxDecoration(
      color: place.landmark ? const Color(0xffffe3ad) : sky,
      borderRadius: BorderRadius.circular(24),
    ),
    child: Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(18, 10, 16, 4),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      place.title,
                      style: const TextStyle(
                        fontSize: 29,
                        color: ink,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    Text(
                      place.hint,
                      style: const TextStyle(fontSize: 15, color: ink),
                    ),
                  ],
                ),
              ),
              if (!place.landmark)
                const Column(
                  children: [
                    Icon(Icons.navigation_rounded, color: Color(0xffda764e)),
                    Text('北'),
                  ],
                ),
            ],
          ),
        ),
        Expanded(
          child: place.landmark
              ? LayoutBuilder(
                  builder: (context, c) {
                    final side = c.maxWidth < c.maxHeight
                        ? c.maxWidth
                        : c.maxHeight;
                    return Center(
                      child: SizedBox.square(
                        dimension: side,
                        child: Stack(
                          children: [
                            Positioned.fill(
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(18),
                                child: Image.asset(
                                  place.image,
                                  fit: BoxFit.cover,
                                  semanticLabel: '${place.title}立体示意图',
                                ),
                              ),
                            ),
                            for (final (a, t) in switch (place) {
                              Place.gate => [
                                (const Alignment(-.75, .70), '城门'),
                                (const Alignment(.38, -.20), '瓮城'),
                              ],
                              Place.lake => [
                                (const Alignment(.15, .20), '洲'),
                                (const Alignment(.76, .70), '湖水'),
                              ],
                              _ => [
                                (const Alignment(.65, .76), '秦淮河'),
                                (const Alignment(-.6, -.55), '夫子庙'),
                              ],
                            })
                              Align(
                                alignment: a,
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(12),
                                  onTap: () => showMapNote(
                                    context,
                                    t,
                                    switch (t) {
                                      '城门' => '城门是穿过城墙的入口。沿着拱形门洞往里走，还能看到下一道门。',
                                      '瓮城' => '两道门之间的院子，四周都是高墙。站在上面能一眼望见院子里面。',
                                      '洲' => '湖水里露出的陆地叫洲。玄武湖里的五个洲有桥和堤相连。',
                                      '湖水' => '水面围着洲，人在岸上能看见洲上的树和亭子。',
                                      '秦淮河' => '秦淮河从夫子庙旁流过，沿岸有桥、街市和看灯的人。',
                                      _ => '夫子庙里的夫子指孔子。人们在这里纪念这位古代的老师。',
                                    },
                                  ),
                                  child: DecoratedBox(
                                    decoration: BoxDecoration(
                                      color: cream,
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: Padding(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 12,
                                        vertical: 12,
                                      ),
                                      child: Text(
                                        '$t  ⊕',
                                        style: const TextStyle(
                                          fontWeight: FontWeight.bold,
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
                  },
                )
              : AtlasMap(
                  key: ValueKey(place),
                  place: place,
                  open: open,
                  controller: controller,
                  highlight: highlight,
                ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 3, 12, 8),
          child: Align(
            alignment: Alignment.centerLeft,
            child: Text(
              [
                '全国政区与主要河流',
                '江苏水系与省会位置',
                '南京市域与老城位置',
                '南京老城地标位置示意',
                '玄武湖湖岸示意',
                '夫子庙街区示意',
                '中华门结构示意',
              ][place.index],
              style: const TextStyle(fontSize: 13, color: ink),
            ),
          ),
        ),
      ],
    ),
  );
}

class Reader extends StatelessWidget {
  const Reader({
    super.key,
    required this.place,
    required this.controller,
    required this.open,
    required this.back,
    this.highlight,
  });
  final Place place;
  final ScrollController controller;
  final ValueChanged<Place> open;
  final VoidCallback back;
  final Place? highlight;
  @override
  Widget build(BuildContext context) {
    final p = place;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: cream,
        border: Border.all(color: const Color(0xffd8e1d5)),
        boxShadow: const [
          BoxShadow(
            color: Color(0x120e4036),
            offset: Offset(0, 3),
            blurRadius: 8,
          ),
        ],
        borderRadius: BorderRadius.circular(24),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          children: [
            Expanded(
              child: ListView(
                controller: controller,
                padding: EdgeInsets.zero,
                children: [
                  if (p.index < 3)
                    ClipRRect(
                      borderRadius: BorderRadius.circular(18),
                      child: AspectRatio(
                        aspectRatio: 1.52,
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            Image.asset(
                              p.image,
                              fit: BoxFit.cover,
                              semanticLabel: p.hint,
                            ),
                            const DecoratedBox(
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  begin: Alignment.topCenter,
                                  end: Alignment.bottomCenter,
                                  colors: [
                                    Colors.transparent,
                                    Color(0xc5163435),
                                  ],
                                  stops: [.43, 1],
                                ),
                              ),
                            ),
                            Align(
                              alignment: Alignment.bottomLeft,
                              child: Padding(
                                padding: const EdgeInsets.all(16),
                                child: Text(
                                  p.question,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontWeight: FontWeight.w800,
                                    fontSize: 27,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    )
                  else
                    Text(
                      p.question,
                      style: const TextStyle(
                        fontSize: 26,
                        fontWeight: FontWeight.w800,
                        color: ink,
                      ),
                    ),
                  const SizedBox(height: 16),
                  Text(
                    p.story,
                    style: const TextStyle(
                      fontSize: 20,
                      height: 1.55,
                      color: ink,
                    ),
                  ),
                  if (features.containsKey(p)) ...[
                    const Divider(height: 32, color: Color(0xffd9e1d1)),
                    const Text(
                      '图上看一看',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        color: ink,
                        fontSize: 17,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 7,
                      runSpacing: 3,
                      children: [
                        for (final f in features[p]!)
                          ActionChip(
                            avatar: const Icon(Icons.place_outlined, size: 17),
                            label: Text(f.title),
                            onPressed: () =>
                                showMapNote(context, f.title, f.story),
                          ),
                      ],
                    ),
                  ],
                  if (p == Place.oldtown)
                    for (final item in [Place.lake, Place.temple, Place.gate])
                      Padding(
                        padding: const EdgeInsets.only(top: 10),
                        child: Material(
                          color: [
                            const Color(0xffe5f4eb),
                            const Color(0xfffff0c9),
                            const Color(0xfff6e5db),
                          ][item.index - 4],
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                            side: BorderSide(
                              color: highlight == item
                                  ? Colors.deepOrange
                                  : Colors.transparent,
                            ),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: ListTile(
                            key: ValueKey('card-${item.name}'),
                            contentPadding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 6,
                            ),
                            leading: ClipRRect(
                              borderRadius: BorderRadius.circular(10),
                              child: Image.asset(
                                item.image,
                                width: 52,
                                height: 52,
                                fit: BoxFit.cover,
                              ),
                            ),
                            title: Text(
                              item.title,
                              style: const TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            subtitle: Text(item.hint),
                            trailing: const Icon(Icons.chevron_right),
                            onTap: () => open(item),
                          ),
                        ),
                      ),
                  if (p.landmark)
                    Container(
                      margin: const EdgeInsets.only(top: 20),
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: const Color(0xffffefbf),
                        borderRadius: BorderRadius.circular(15),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            '在老城的哪里？',
                            style: TextStyle(
                              fontSize: 19,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            p.location,
                            style: const TextStyle(fontSize: 17),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            if (p != Place.oldtown)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    key: const ValueKey('primary'),
                    onPressed: p.landmark
                        ? back
                        : () => open(Place.values[p.index + 1]),
                    style: FilledButton.styleFrom(
                      backgroundColor: gold,
                      foregroundColor: ink,
                      minimumSize: const Size(48, 52),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                      ),
                    ),
                    icon: Icon(
                      p.landmark ? Icons.arrow_back : Icons.arrow_forward,
                    ),
                    label: Text(
                      p.landmark
                          ? '回到老城地图'
                          : ['去江苏看看', '去南京看看', '打开老城地图'][p.index],
                      style: const TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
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
}
