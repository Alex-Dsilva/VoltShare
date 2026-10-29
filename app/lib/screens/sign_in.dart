import 'package:flutter/material.dart';

import '../auth/auth_service.dart';
import '../strings.dart';
import '../util/errors.dart';
import '../widgets/listen_button.dart';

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
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      for (final icon in [Icons.power, Icons.directions_car, Icons.two_wheeler]) ...[
                        Icon(icon, size: 56, color: theme.colorScheme.primary),
                        if (icon != Icons.two_wheeler) const SizedBox(width: 20),
                      ],
                    ],
                  ),
                  const SizedBox(height: 12),
                  Text(Strings.appName, textAlign: TextAlign.center, style: theme.textTheme.headlineMedium),
                  const SizedBox(height: 8),
                  Text(Strings.signInTagline, textAlign: TextAlign.center, style: theme.textTheme.bodyLarge),
                  const Center(child: ListenButton(text: Strings.signInSpoken)),
                  if (widget.notice != null) ...[
                    const SizedBox(height: 16),
                    Text(widget.notice!, textAlign: TextAlign.center, style: theme.textTheme.bodyMedium),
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
