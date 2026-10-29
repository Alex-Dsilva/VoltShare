import 'package:flutter/material.dart';

import 'api/api_client.dart';
import 'auth/auth_service.dart';
import 'auth/session.dart';
import 'config.dart';
import 'screens/home_shell.dart';
import 'screens/sign_in.dart';
import 'strings.dart';
import 'util/location.dart';

class AmpParkApp extends StatefulWidget {
  const AmpParkApp({super.key, required this.config, required this.auth, required this.api, required this.location});

  final AppConfig config;
  final AuthService auth;
  final ApiClient api;
  final LocationService location;

  @override
  State<AmpParkApp> createState() => _AmpParkAppState();
}

class _AmpParkAppState extends State<AmpParkApp> {
  late final Session _session = Session(widget.auth, widget.api);

  @override
  void initState() {
    super.initState();
    _session.start();
  }

  @override
  void dispose() {
    _session.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    const seed = Color(0xFF00A86B);
    return MaterialApp(
      title: Strings.appName,
      theme: ThemeData(colorSchemeSeed: seed, useMaterial3: true),
      darkTheme: ThemeData(colorSchemeSeed: seed, brightness: Brightness.dark, useMaterial3: true),
      home: ListenableBuilder(
        listenable: _session,
        builder: (context, _) => _session.signedIn
            ? HomeShell(key: const Key('home-shell'), api: widget.api, location: widget.location, session: _session, auth: widget.auth)
            : SignInScreen(auth: widget.auth, showDevSignIn: widget.config.devAuth, notice: _session.notice),
      ),
    );
  }
}
