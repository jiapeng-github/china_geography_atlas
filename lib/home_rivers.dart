import 'package:flutter/material.dart';

/// Projected over the full nationwide relief panorama, including its paper margin.
/// The river lines follow the atlas's Natural Earth main-stem records. Mountain
/// accents mark DEM uplands and the same Qinling section as the terrain viewer.
class HomeRiversOverlay extends StatelessWidget {
  const HomeRiversOverlay({super.key});

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: Image.asset(
      'assets/home/river-relief.webp',
      fit: BoxFit.fill,
      excludeFromSemantics: true,
    ),
  );
}
