import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'atlas_home.dart';
import 'atlas_library.dart';
import 'china_map.dart';
import 'terrain_flight.dart' show TerrainFlightPage;

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations([
    DeviceOrientation.landscapeLeft,
    DeviceOrientation.landscapeRight,
  ]);
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  final journal = AtlasJournal();
  await journal.restore();
  runApp(ChinaGeographyAtlas(journal: journal));
}

class ChinaGeographyAtlas extends StatefulWidget {
  const ChinaGeographyAtlas({super.key, this.journal});
  final AtlasJournal? journal;

  @override
  State<ChinaGeographyAtlas> createState() => _ChinaGeographyAtlasState();
}

class _ChinaGeographyAtlasState extends State<ChinaGeographyAtlas> {
  late final journal = widget.journal ?? AtlasJournal();
  @override
  void dispose() {
    if (widget.journal == null) journal.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: '中国地理大百科',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(seedColor: pine, surface: paper),
      scaffoldBackgroundColor: paper,
      iconTheme: const IconThemeData(color: pine),
    ),
    home: _AtlasShell(journal: journal),
  );
}

class _AtlasShell extends StatefulWidget {
  const _AtlasShell({required this.journal});
  final AtlasJournal journal;
  @override
  State<_AtlasShell> createState() => _AtlasShellState();
}

class _AtlasShellState extends State<_AtlasShell> {
  LibraryView? panel;
  bool entering = false;

  Future<void> open(AtlasEntry entry) async {
    if (entering) return;
    entering = true;
    try {
      unawaited(widget.journal.record(entry));
      await Navigator.push<void>(
        context,
        MaterialPageRoute<void>(
          builder: (_) => entry.module == AtlasModule.terrain
              ? TerrainFlightPage(initialPlace: entry.place)
              : ChinaMapPage(initialPlace: entry.place),
        ),
      );
    } finally {
      entering = false;
    }
  }

  Future<void> library(LibraryView view) async {
    if (panel != null) return;
    setState(() => panel = view);
    final item = await showDialog<AtlasEntry>(
      context: context,
      builder: (_) => LibrarySheet(view: view, journal: widget.journal),
    );
    if (!mounted) return;
    setState(() => panel = null);
    if (item != null) await open(item);
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.journal,
    builder: (_, _) => AtlasHome(
      latest: widget.journal.recent.firstOrNull,
      panel: panel,
      open: open,
      library: library,
    ),
  );
}
