import 'dart:async';

import 'package:shared_preferences/shared_preferences.dart';

/// Runs before every test file: an empty in-memory store, so screens that remember things (the Range tab) can load.
Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  SharedPreferences.setMockInitialValues({});
  await testMain();
}
