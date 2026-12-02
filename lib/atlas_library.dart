import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'china_map.dart';

const pine = Color(0xff093f33);
const paper = Color(0xfffaf8ee);
const secondaryInk = Color(0xff42574a);
const lineColor = Color(0xffc6d2bf);

enum AtlasModule { terrain, regions }

class AtlasEntry {
  const AtlasEntry(
    this.key,
    this.title,
    this.detail,
    this.module, [
    this.place,
  ]);
  final String key;
  final String title;
  final String detail;
  final AtlasModule module;
  final String? place;
  IconData get icon => module == AtlasModule.regions
      ? Icons.map_outlined
      : Icons.landscape_outlined;
}

const terrain = AtlasEntry('terrain', '中国山河', '飞越山脉与河流', AtlasModule.terrain);
const regions = AtlasEntry('map', '中国地图', '查找省份与城市', AtlasModule.regions);
const yangtze = AtlasEntry(
  'river',
  '沿着长江看中国',
  '长江三峡 · 从群山之间看河道',
  AtlasModule.terrain,
  'yangtze',
);
const plateau = AtlasEntry(
  'plateau',
  '走进青藏高原',
  '青藏高原 · 探索高原上的山川与湖泊',
  AtlasModule.terrain,
  'plateau',
);
const relief = AtlasEntry(
  'relief',
  '认识中国的地貌',
  '地貌图鉴 · 看高原、盆地与平原',
  AtlasModule.terrain,
  'relief',
);
const yellow = AtlasEntry(
  'yellow',
  '黄河',
  '河流 · 看黄河在北方拐的大弯',
  AtlasModule.terrain,
  'yellow',
);
const himalaya = AtlasEntry(
  'himalaya',
  '喜马拉雅山脉',
  '山脉 · 沿着高原南缘看群峰',
  AtlasModule.terrain,
  'himalaya',
);
const featured = [yangtze, plateau, relief];
const terrainPlaces = [
  yellow,
  himalaya,
  AtlasEntry('middle', '长江', '河流 · 武汉附近的长江中游', AtlasModule.terrain, 'middle'),
  AtlasEntry('basin', '四川盆地', '盆地 · 看四周山地围住的低地', AtlasModule.terrain, 'basin'),
  AtlasEntry('tarim', '塔里木盆地', '盆地 · 天山与昆仑山之间', AtlasModule.terrain, 'tarim'),
  AtlasEntry('qinghai', '青海湖', '湖泊 · 在高原上找湖泊', AtlasModule.terrain, 'qinghai'),
  AtlasEntry(
    'northplain',
    '华北平原',
    '平原 · 从山脚望向平地',
    AtlasModule.terrain,
    'northplain',
  ),
  AtlasEntry(
    'northeast',
    '东北平原',
    '平原 · 东北的开阔低地',
    AtlasModule.terrain,
    'northeast',
  ),
  AtlasEntry('taiwan', '台湾山地', '山地 · 从岛上看海', AtlasModule.terrain, 'taiwan'),
  AtlasEntry('hainan', '海南岛', '岛屿 · 中部的山地', AtlasModule.terrain, 'hainan'),
  AtlasEntry('southsea', '南海', '海域 · 向南看大海', AtlasModule.terrain, 'southsea'),
];
final catalogue = <AtlasEntry>[
  terrain,
  regions,
  ...featured,
  ...terrainPlaces,
  for (final name in provinceNames)
    AtlasEntry('area-$name', name, '中国地图 · 省级行政区', AtlasModule.regions, name),
  for (final name in jiangsuCityNames)
    AtlasEntry('area-$name', name, '中国地图 · 江苏省的城市', AtlasModule.regions, name),
];
final entryByKey = {for (final item in catalogue) item.key: item};

class AtlasJournal extends ChangeNotifier {
  static const _channel = MethodChannel('familyatlas/library');
  List<String> _recent = [];
  List<String> _saved = [];
  Iterable<AtlasEntry> get recent => _recent.map((k) => entryByKey[k]!);
  Iterable<AtlasEntry> get saved => _saved.map((k) => entryByKey[k]!);
  bool isSaved(AtlasEntry item) => _saved.contains(item.key);

  Future<void> restore() async {
    try {
      final data = await _channel.invokeMapMethod<String, dynamic>('read');
      List<String> read(String key) => ((data?[key] as List?) ?? const [])
          .whereType<String>()
          .where(entryByKey.containsKey)
          .toSet()
          .toList();
      _recent = read('recent');
      _saved = read('saved');
    } on MissingPluginException {
      // Widget tests run without the Android local preferences bridge.
    } on PlatformException {
      // A fresh in-memory journal still allows browsing when storage is unavailable.
    }
  }

  Future<void> record(AtlasEntry entry) async {
    _recent = [
      entry.key,
      ..._recent.where((key) => key != entry.key),
    ].take(60).toList();
    await _persist();
  }

  Future<void> toggle(AtlasEntry item) async {
    if (!_saved.remove(item.key)) _saved.insert(0, item.key);
    await _persist();
  }

  Future<void> _persist() async {
    notifyListeners();
    try {
      await _channel.invokeMethod<void>('write', {
        'recent': _recent,
        'saved': _saved,
      });
    } on MissingPluginException {
      // Non-Android hosts keep this session in memory.
    } on PlatformException {
      // Keep the current session usable if local storage cannot be written.
    }
  }
}

enum LibraryView {
  search('查找地理'),
  topics('地理专题'),
  recent('我的足迹'),
  saved('我的收藏');

  const LibraryView(this.label);
  final String label;
}

class LibrarySheet extends StatefulWidget {
  const LibrarySheet({super.key, required this.view, required this.journal});
  final LibraryView view;
  final AtlasJournal journal;

  @override
  State<LibrarySheet> createState() => _LibrarySheetState();
}

class _LibrarySheetState extends State<LibrarySheet> {
  String query = '';
  @override
  Widget build(BuildContext context) {
    final search = widget.view == LibraryView.search;
    return SafeArea(
      child: Dialog(
        backgroundColor: paper,
        insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 18),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 660, maxHeight: 560),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 16, 16, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        widget.view.label,
                        style: const TextStyle(
                          fontSize: 25,
                          color: pine,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: '关闭',
                      onPressed: () => Navigator.pop(context),
                      icon: const Icon(Icons.close),
                    ),
                  ],
                ),
                if (search)
                  Padding(
                    padding: const EdgeInsets.only(top: 8, bottom: 12),
                    child: TextField(
                      autofocus: true,
                      onChanged: (v) => setState(() => query = v.trim()),
                      textInputAction: TextInputAction.search,
                      decoration: const InputDecoration(
                        prefixIcon: Icon(Icons.search),
                        hintText: '输入山川、河流、省份或城市',
                        border: OutlineInputBorder(),
                      ),
                    ),
                  ),
                Expanded(
                  child: ListenableBuilder(
                    listenable: widget.journal,
                    builder: (context, _) {
                      final items = switch (widget.view) {
                        LibraryView.search => catalogue.where(
                          (e) =>
                              e.title.contains(query) ||
                              e.detail.contains(query),
                        ),
                        LibraryView.topics => featured,
                        LibraryView.recent => widget.journal.recent,
                        LibraryView.saved => widget.journal.saved,
                      };
                      final results = items.toList();
                      if (results.isEmpty) {
                        return Center(
                          child: Text(switch (widget.view) {
                            LibraryView.recent => '打开一张地图，这里就会留下足迹。',
                            LibraryView.saved => '在搜索或专题里点一下书签，就能在这里找到它。',
                            _ => '没有找到这个地点，试试「江苏」或「长江」。',
                          }, textAlign: TextAlign.center),
                        );
                      }
                      return ListView.separated(
                        itemCount: results.length,
                        separatorBuilder: (_, _) =>
                            const Divider(height: 1, color: lineColor),
                        itemBuilder: (context, i) {
                          final entry = results[i];
                          final saved = widget.journal.isSaved(entry);
                          return ListTile(
                            contentPadding: const EdgeInsets.symmetric(
                              horizontal: 2,
                              vertical: 2,
                            ),
                            leading: Icon(entry.icon, color: pine),
                            title: Text(
                              entry.title,
                              style: const TextStyle(
                                color: pine,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            subtitle: Text(entry.detail),
                            onTap: () => Navigator.pop(context, entry),
                            trailing: IconButton(
                              tooltip: saved
                                  ? '取消收藏${entry.title}'
                                  : '收藏${entry.title}',
                              icon: Icon(
                                saved ? Icons.bookmark : Icons.bookmark_border,
                                color: pine,
                              ),
                              onPressed: () => widget.journal.toggle(entry),
                            ),
                          );
                        },
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
