import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart' show PlatformViewHitTestBehavior;
import 'package:flutter/services.dart';

/// Standalone Android tablet preview of the terrain viewer.
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations([
    DeviceOrientation.landscapeLeft,
    DeviceOrientation.landscapeRight,
  ]);
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
      systemNavigationBarColor: Colors.transparent,
      systemNavigationBarIconBrightness: Brightness.dark,
    ),
  );
  runApp(
    const MaterialApp(
      debugShowCheckedModeBanner: false,
      title: '中国山河',
      home: TerrainFlightPage(),
    ),
  );
}

class TerrainFlightPage extends StatefulWidget {
  const TerrainFlightPage({super.key, this.initialPlace});

  /// A place or study id from the offline viewer. Null opens the national map.
  final String? initialPlace;

  @override
  State<TerrainFlightPage> createState() => _TerrainFlightPageState();
}

class _TerrainFlightPageState extends State<TerrainFlightPage> {
  static const viewType = 'familyatlas/terrain-flight';
  MethodChannel? _view;
  bool _handlingBack = false;

  Future<void> _leaveMap() async {
    if (!mounted || ModalRoute.of(context)?.isCurrent != true) return;
    final navigator = Navigator.of(context);
    if (navigator.canPop()) {
      navigator.pop();
    } else {
      await SystemNavigator.pop();
    }
  }

  Future<void> _back() async {
    if (_handlingBack) return;
    _handlingBack = true;
    try {
      final consumed = await _view?.invokeMethod<bool>('back');
      if (consumed != true) await _leaveMap();
    } on MissingPluginException {
      // Back can arrive while Android is still attaching the platform view.
      await _leaveMap();
    } finally {
      _handlingBack = false;
    }
  }

  @override
  void dispose() {
    _view?.setMethodCallHandler(null);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope<void>(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) unawaited(_back());
      },
      child: ColoredBox(
        color: const Color(0xffcde5e2),
        child: SafeArea(
          child: PlatformViewLink(
            viewType: viewType,
            surfaceFactory: (context, controller) => AndroidViewSurface(
              controller: controller as AndroidViewController,
              gestureRecognizers:
                  const <Factory<OneSequenceGestureRecognizer>>{},
              hitTestBehavior: PlatformViewHitTestBehavior.opaque,
            ),
            onCreatePlatformView: (params) {
              final controller = PlatformViewsService.initExpensiveAndroidView(
                id: params.id,
                viewType: viewType,
                layoutDirection: TextDirection.ltr,
                creationParams: {
                  'embedded': Navigator.of(context).canPop(),
                  'place': widget.initialPlace,
                },
                creationParamsCodec: const StandardMessageCodec(),
                onFocus: () => params.onFocusChanged(true),
              );
              controller.addOnPlatformViewCreatedListener((id) {
                if (!mounted) return;
                _view = MethodChannel('$viewType/$id')
                  ..setMethodCallHandler((call) async {
                    if (call.method == 'home') await _leaveMap();
                  });
                params.onPlatformViewCreated(id);
              });
              unawaited(controller.create());
              return controller;
            },
          ),
        ),
      ),
    );
  }
}
