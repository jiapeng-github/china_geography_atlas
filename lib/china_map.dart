import 'package:flutter/material.dart';

import 'administrative_map.dart';
export 'administrative_map.dart'
    show ChinaMapPreview, provinceNames, jiangsuCityNames;

const _pine = Color(0xff124b3b);
const _muted = Color(0xff486a60);
const _line = Color(0xffcbd9c7);

class ChinaMapPage extends StatefulWidget {
  const ChinaMapPage({super.key, this.initialPlace});
  final String? initialPlace;

  @override
  State<ChinaMapPage> createState() => _ChinaMapPageState();
}

class _ChinaMapPageState extends State<ChinaMapPage> {
  final _camera = TransformationController();
  final _query = TextEditingController();
  final _directory = ScrollController(keepScrollOffset: false);
  MapExtent _extent = MapExtent.china;
  String? _selection;

  @override
  void initState() {
    super.initState();
    final start = widget.initialPlace?.trim();
    if (start == null || start.isEmpty) return;
    for (final level in MapExtent.values) {
      for (final name in level.names) {
        if (start == name || start == shortRegionName(name)) {
          _setTarget(level, name);
          return;
        }
      }
    }
  }

  void _setTarget(MapExtent level, String name) {
    _extent = level;
    _selection = null;
    if (name == '江苏省') {
      _extent = MapExtent.jiangsu;
    } else if (name == '南京市') {
      _extent = MapExtent.nanjing;
    } else {
      _selection = name;
    }
  }

  void _open(String name, {bool fromDirectory = false}) {
    final old = _extent;
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _setTarget(old, name);
      if (_extent != old || fromDirectory) _camera.value = Matrix4.identity();
      if (_extent != old) _query.clear();
    });
    if (_directory.hasClients) _directory.jumpTo(0);
  }

  void _goTo(MapExtent level) {
    setState(() {
      _selection = switch ((_extent, level)) {
        (MapExtent.nanjing, MapExtent.jiangsu) => '南京市',
        (_, MapExtent.china) => '江苏省',
        _ => null,
      };
      _extent = level;
      _camera.value = Matrix4.identity();
      _query.clear();
    });
  }

  @override
  void dispose() {
    _camera.dispose();
    _query.dispose();
    _directory.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope<void>(
      canPop: _extent == MapExtent.china,
      onPopInvokedWithResult: (popped, _) {
        if (!popped && _extent != MapExtent.china) {
          _goTo(
            _extent == MapExtent.nanjing ? MapExtent.jiangsu : MapExtent.china,
          );
        }
      },
      child: Scaffold(
        backgroundColor: const Color(0xfff7f7ed),
        appBar: AppBar(
          foregroundColor: _pine,
          backgroundColor: const Color(0xfffdfbf2),
          leading: IconButton(
            tooltip: '返回探索首页',
            icon: const Icon(Icons.home_outlined),
            onPressed: () => Navigator.of(context).pop(),
          ),
          title: const Text(
            '中国地图',
            style: TextStyle(fontWeight: FontWeight.w800),
          ),
          actions: [
            IconButton(
              tooltip: '地图资料',
              icon: const Icon(Icons.info_outline),
              onPressed: () => showDialog<void>(
                context: context,
                builder: (context) => AlertDialog(
                  title: const Text('地图资料'),
                  content: const Text(
                    '行政区边界使用本机随附的 DataV.GeoAtlas 数据。地图颜色用于区分相邻地区。',
                  ),
                  actions: [
                    TextButton(
                      onPressed: () => Navigator.pop(context),
                      child: const Text('关闭'),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(width: 8),
          ],
        ),
        body: SafeArea(
          top: false,
          child: LayoutBuilder(
            builder: (context, box) {
              final compact = box.maxWidth < 680;
              final map = _buildMap();
              final list = _buildDirectory();
              return Padding(
                padding: EdgeInsets.all(compact ? 8 : 16),
                child: compact
                    ? Column(
                        children: [
                          Expanded(flex: 5, child: map),
                          const SizedBox(height: 8),
                          Expanded(flex: 6, child: list),
                        ],
                      )
                    : Row(
                        children: [
                          Expanded(flex: 2, child: map),
                          const SizedBox(width: 16),
                          Flexible(child: list),
                        ],
                      ),
              );
            },
          ),
        ),
      ),
    );
  }

  Widget _buildMap() => DecoratedBox(
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(22),
      border: Border.all(color: _line),
      gradient: const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Color(0xfff4f6e9), Color(0xffe5f2e7), Color(0xffcbe8e9)],
      ),
    ),
    child: ClipRRect(
      borderRadius: BorderRadius.circular(22),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(10, 6, 8, 0),
            child: Row(
              children: [
                for (final level in MapExtent.values.take(
                  _extent.index + 1,
                )) ...[
                  if (level != MapExtent.china)
                    const Icon(Icons.chevron_right, color: _muted, size: 17),
                  TextButton(
                    onPressed: level == _extent ? null : () => _goTo(level),
                    style: TextButton.styleFrom(
                      foregroundColor: _muted,
                      disabledForegroundColor: _pine,
                      padding: const EdgeInsets.symmetric(horizontal: 5),
                      minimumSize: const Size(40, 44),
                    ),
                    child: Text(
                      level.title,
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                ],
              ],
            ),
          ),
          Expanded(
            child: InteractiveViewer(
              key: ValueKey('map-${_extent.name}'),
              transformationController: _camera,
              maxScale: 5,
              child: RegionMap(
                extent: _extent,
                selected: _selection,
                onSelect: _open,
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 0, 12, 4),
            child: Row(
              children: [
                const Icon(Icons.touch_app_outlined, color: _muted, size: 18),
                const SizedBox(width: 6),
                const Expanded(
                  child: Text('点选地区 · 双指缩放', style: TextStyle(color: _muted)),
                ),
                IconButton(
                  tooltip: '复位地图',
                  onPressed: () => _camera.value = Matrix4.identity(),
                  icon: const Icon(Icons.zoom_out_map, size: 20, color: _pine),
                ),
              ],
            ),
          ),
        ],
      ),
    ),
  );

  Widget _buildDirectory() {
    final text = _query.text.trim();
    final names = _extent.names.where((name) => name.contains(text)).toList();
    final title =
        _selection ??
        switch (_extent) {
          MapExtent.china => '认识省级行政区',
          MapExtent.jiangsu => '江苏有哪些城市？',
          MapExtent.nanjing => '南京有哪些区？',
        };
    final note = _selection == null
        ? switch (_extent) {
            MapExtent.china => '找到你熟悉的省份，点江苏还可以看城市。',
            MapExtent.jiangsu => '长江穿过江苏南部，向东流入东海。南京是江苏的省会。',
            MapExtent.nanjing => '南京横跨长江两岸，紫金山和玄武湖都在这里。',
          }
        : _regionNote(_selection!, _extent);
    return Material(
      color: const Color(0xfffffcf3),
      shape: RoundedRectangleBorder(
        side: const BorderSide(color: _line),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
        child: CustomScrollView(
          controller: _directory,
          slivers: [
            SliverToBoxAdapter(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${_extent.title} · ${_extent.names.length} 个${_extent.regionType}',
                    style: const TextStyle(color: _muted, fontSize: 13),
                  ),
                  const SizedBox(height: 5),
                  Text(
                    title,
                    style: const TextStyle(
                      color: _pine,
                      fontSize: 23,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    note,
                    style: const TextStyle(color: _muted, height: 1.4),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _query,
                    onChanged: (_) => setState(() {}),
                    style: const TextStyle(color: _pine),
                    decoration: InputDecoration(
                      isDense: true,
                      hintText: '查找${_extent.regionType}',
                      prefixIcon: const Icon(Icons.search),
                      suffixIcon: text.isEmpty
                          ? null
                          : IconButton(
                              tooltip: '清空搜索',
                              icon: const Icon(Icons.close),
                              onPressed: () => setState(_query.clear),
                            ),
                      border: const OutlineInputBorder(
                        borderRadius: BorderRadius.all(Radius.circular(12)),
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  if (names.isEmpty) const Text('没有找到，试试输入名称中的一个字。'),
                ],
              ),
            ),
            SliverList.builder(
              itemCount: names.length,
              itemBuilder: (_, i) {
                final name = names[i];
                final selected = name == _selection;
                final hasChildren = name == '江苏省' || name == '南京市';
                return ListTile(
                  key: ValueKey(name),
                  dense: true,
                  contentPadding: const EdgeInsets.symmetric(horizontal: 8),
                  visualDensity: VisualDensity.standard,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(10),
                  ),
                  selected: selected,
                  selectedTileColor: const Color(0xffdfeddf),
                  title: Text(
                    name,
                    style: TextStyle(
                      color: _pine,
                      fontWeight: selected || hasChildren
                          ? FontWeight.bold
                          : FontWeight.normal,
                    ),
                  ),
                  trailing: Icon(
                    hasChildren
                        ? Icons.chevron_right
                        : Icons.location_on_outlined,
                    size: hasChildren ? 23 : 16,
                    color: _muted,
                  ),
                  onTap: () => _open(name, fromDirectory: true),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

String _regionNote(String name, MapExtent level) {
  if (level == MapExtent.nanjing) return '$name属于江苏省南京市。地图上高亮的区域就是它的位置。';
  if (level == MapExtent.jiangsu) {
    return name == '南京市'
        ? '南京是江苏的省会，点南京可以查看市辖区。'
        : '$name是江苏省的设区市。地图上高亮的区域就是它的位置。';
  }
  if (name.endsWith('特别行政区')) return '$name是我国的特别行政区，位于珠江口一带。';
  if (name.endsWith('市')) return '$name是直辖市，和省同属省级行政区。';
  if (name.endsWith('自治区')) return '$name是我国的五个自治区之一，和省同属省级行政区。';
  return name == '江苏省'
      ? '江苏的省会是南京。点江苏可以查看各个城市。'
      : '$name是我国的一个省。地图上高亮的区域就是它的位置。';
}
