import 'package:flutter/material.dart';

import 'config.dart';
import 'strings.dart';

class AmpParkApp extends StatelessWidget {
  const AmpParkApp({super.key, required this.config});

  final AppConfig config;

  @override
  Widget build(BuildContext context) {
    const seed = Color(0xFF00A86B);
    return MaterialApp(
      title: Strings.appName,
      theme: ThemeData(colorSchemeSeed: seed, useMaterial3: true),
      darkTheme: ThemeData(colorSchemeSeed: seed, brightness: Brightness.dark, useMaterial3: true),
      home: const Scaffold(body: Center(child: Text(Strings.appName))),
    );
  }
}
