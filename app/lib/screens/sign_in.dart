import 'package:flutter/material.dart';

import '../auth/auth_service.dart';
import '../strings.dart';
import '../util/errors.dart';

class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key, required this.auth, required this.showDevSignIn, this.notice});

  final AuthService auth;
  final bool showDevSignIn;

  /// Shown above the button, e.g. "Your session has expired".
  final String? notice;

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  bool _busy = false;

  Future<void> _signIn() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await widget.auth.signInWithGoogle();
    } on Object catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Icon(Icons.ev_station, size: 72, color: theme.colorScheme.primary, semanticLabel: Strings.appName),
                  const SizedBox(height: 12),
                  Text(Strings.appName, textAlign: TextAlign.center, style: theme.textTheme.headlineMedium),
                  const SizedBox(height: 8),
                  Text(Strings.signInTagline, textAlign: TextAlign.center, style: theme.textTheme.bodyLarge),
                  if (widget.notice != null) ...[
                    const SizedBox(height: 16),
                    Text(widget.notice!, textAlign: TextAlign.center, style: TextStyle(color: theme.colorScheme.error)),
                  ],
                  const SizedBox(height: 32),
                  FilledButton.icon(
                    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                    onPressed: _busy ? null : _signIn,
                    icon: _busy
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Icon(Icons.login),
                    label: const Text(Strings.signInWithGoogle),
                  ),
                  if (widget.showDevSignIn) ...[
                    const SizedBox(height: 12),
                    OutlinedButton(
                      style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                      onPressed: _busy ? null : _signIn,
                      child: const Text(Strings.continueAsDev),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
