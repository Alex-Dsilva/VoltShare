import 'package:flutter/foundation.dart';

/// Build-time settings from `--dart-define=API_BASE=...` and `--dart-define=AUTH=dev|firebase`.
/// A release build can never run with the dev auth stub or a plain-http API.
class AppConfig {
  AppConfig({required this.apiBase, required this.devAuth, required this.isRelease}) {
    if (isRelease && devAuth) {
      throw StateError('AUTH=dev is not allowed in a release build');
    }
    if (isRelease && !apiBase.startsWith('https://')) {
      throw ArgumentError.value(apiBase, 'apiBase', 'a release build needs an https:// API');
    }
  }

  factory AppConfig.fromEnvironment() => AppConfig(
        apiBase: const String.fromEnvironment('API_BASE', defaultValue: 'http://10.0.2.2:5000'),
        devAuth: const String.fromEnvironment('AUTH', defaultValue: 'firebase') == 'dev',
        isRelease: kReleaseMode,
      );

  final String apiBase;
  final bool devAuth;
  final bool isRelease;
}
