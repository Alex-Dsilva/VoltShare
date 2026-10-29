import 'package:flutter/material.dart';

import 'app.dart';
import 'config.dart';

void main() {
  runApp(AmpParkApp(config: AppConfig.fromEnvironment()));
}
