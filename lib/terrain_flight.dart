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
      home: _FlightMap(),
    ),
  );
}

class _FlightMap extends StatefulWidget {
  const _FlightMap();

  @override
  State<_FlightMap> createState() => _FlightMapState();
}

class _FlightMapState extends State<_FlightMap> {
  static const viewType = 'familyatlas/terrain-flight';
  MethodChannel? _view;
  bool _handlingBack = false;

  Future<void> _back() async {
    if (_handlingBack) return;
    _handlingBack = true;
    try {
      final consumed = await _view?.invokeMethod<bool>('back');
      if (consumed != true && mounted) await SystemNavigator.pop();
    } finally {
      _handlingBack = false;
    }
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
                onFocus: () => params.onFocusChanged(true),
              );
              controller.addOnPlatformViewCreatedListener((id) {
                _view = MethodChannel('$viewType/$id');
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
