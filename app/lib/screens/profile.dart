import 'package:flutter/material.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../auth/auth_service.dart';
import '../auth/session.dart';
import '../strings.dart';
import '../util/errors.dart';
import '../util/validators.dart';
import 'legal.dart';

/// Edit your details, read the legal pages, sign out, or delete the account.
class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key, required this.session, required this.api, required this.auth});

  final Session session;
  final ApiClient api;
  final AuthService auth;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: session,
      builder: (context, _) {
        final profile = session.profile;
        if (profile == null) {
          return SafeArea(
            child: Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Text(Strings.profileLoadFailed, textAlign: TextAlign.center),
                    const SizedBox(height: 12),
                    FilledButton.tonal(onPressed: session.reloadProfile, child: const Text(Strings.retry)),
                  ],
                ),
              ),
            ),
          );
        }
        return _ProfileForm(key: ValueKey(profile.id), session: session, api: api, auth: auth, profile: profile);
      },
    );
  }
}

class _ProfileForm extends StatefulWidget {
  const _ProfileForm({super.key, required this.session, required this.api, required this.auth, required this.profile});

  final Session session;
  final ApiClient api;
  final AuthService auth;
  final Profile profile;

  @override
  State<_ProfileForm> createState() => _ProfileFormState();
}

class _ProfileFormState extends State<_ProfileForm> {
  late final _name = TextEditingController(text: widget.profile.fullName ?? '');
  late final _phone = TextEditingController(text: widget.profile.phone ?? '');
  late final _evModel = TextEditingController(text: widget.profile.evModel ?? '');
  late final _reg = TextEditingController(text: widget.profile.vehicleReg ?? '');
  late final _upi = TextEditingController(text: widget.profile.upiId ?? '');

  bool _saving = false;
  bool _deleting = false;
  String? _message;
  String? _error;

  Profile get _current => widget.session.profile ?? widget.profile;

  @override
  void dispose() {
    for (final c in [_name, _phone, _evModel, _reg, _upi]) {
      c.dispose();
    }
    super.dispose();
  }

  // ---- validation: an empty field means "leave as it is"; the server cannot clear a field ----

  String? get _nameError => _name.text.trim().length > 80 ? Strings.nameError : null;
  String? get _phoneError => _phone.text.trim().isEmpty || isPhone(_phone.text.trim()) ? null : Strings.phoneError;
  String? get _evError => _evModel.text.trim().length > 60 ? Strings.nameError : null;
  String? get _regError => _reg.text.trim().isEmpty || isVehicleReg(_reg.text) ? null : Strings.regError;
  String? get _upiError => _upi.text.trim().isEmpty || isUpiId(_upi.text.trim()) ? null : Strings.upiError;

  bool get _valid => [_nameError, _phoneError, _evError, _regError, _upiError].every((e) => e == null);

  /// Only fields that are non-empty and different from what is saved.
  String? _changed(TextEditingController c, String? saved, {String Function(String)? normalize}) {
    final text = c.text.trim();
    if (text.isEmpty) return null;
    final value = normalize == null ? text : normalize(text);
    return value == saved ? null : value;
  }

  ({String? name, String? phone, String? ev, String? reg, String? upi}) get _changes => (
        name: _changed(_name, _current.fullName),
        phone: _changed(_phone, _current.phone),
        ev: _changed(_evModel, _current.evModel),
        reg: _changed(_reg, _current.vehicleReg, normalize: normalizeVehicleReg),
        upi: _changed(_upi, _current.upiId),
      );

  bool get _canSave {
    final c = _changes;
    return _valid && !_saving && [c.name, c.phone, c.ev, c.reg, c.upi].any((v) => v != null);
  }

  Future<void> _save() async {
    if (!_canSave) return;
    final c = _changes;
    setState(() {
      _saving = true;
      _error = null;
      _message = null;
    });
    try {
      final updated = await widget.api.updateMe(fullName: c.name, phone: c.phone, evModel: c.ev, vehicleReg: c.reg, upiId: c.upi);
      widget.session.updateProfile(updated);
      if (mounted) setState(() => _message = Strings.profileSaved);
    } on Object catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  // ---- delete account ----

  Future<void> _confirmDelete() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (_) => const _DeleteDialog(),
    );
    if (confirmed == true) await _delete();
  }

  Future<void> _delete() async {
    if (_deleting) return;
    setState(() {
      _deleting = true;
      _error = null;
    });
    try {
      await widget.api.deleteMe(); // the server data first; if this fails nothing is lost and we stay signed in
    } on Object catch (e) {
      if (mounted) {
        setState(() {
          _error = errorText(e);
          _deleting = false;
        });
      }
      return;
    }
    // The server data is gone. Now remove the sign-in account, asking for one fresh sign-in if the provider insists.
    try {
      try {
        await widget.auth.deleteAccount();
      } on ReauthRequiredException {
        await widget.auth.signInWithGoogle();
        await widget.auth.deleteAccount();
      }
    } on Object {
      // Nothing is left on our side; signing out below still ends the session.
    }
    widget.session.setNotice(Strings.accountDeleted);
    await widget.auth.signOut();
  }

  void _open(String title, String body) {
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => LegalScreen(title: title, body: body)));
  }

  Widget _field(String key, TextEditingController c, String label, String? error, {TextInputType? type, TextCapitalization caps = TextCapitalization.none}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: TextField(
        key: Key(key),
        controller: c,
        keyboardType: type,
        textCapitalization: caps,
        decoration: InputDecoration(labelText: label, errorText: error),
        onChanged: (_) => setState(() => _message = null),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SafeArea(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
        children: [
          Text(Strings.profileTitle, style: theme.textTheme.headlineSmall),
          const SizedBox(height: 16),
          Row(children: [
            CircleAvatar(
              radius: 32,
              backgroundColor: theme.colorScheme.primary,
              child: Text(
                (_current.fullName?.trim().isNotEmpty ?? false) ? _current.fullName!.trim()[0].toUpperCase() : '?',
                style: theme.textTheme.headlineMedium?.copyWith(color: theme.colorScheme.onPrimary),
              ),
            ),
            const SizedBox(width: 16),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                if (_current.fullName?.trim().isNotEmpty ?? false) Text(_current.fullName!, style: theme.textTheme.titleLarge),
                if (_current.email != null)
                  Text(_current.email!, style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
              ]),
            ),
          ]),
          const SizedBox(height: 24),
          _field('name-field', _name, Strings.fullNameLabel, _nameError, caps: TextCapitalization.words),
          _field('phone-field', _phone, Strings.phoneLabel, _phoneError, type: TextInputType.phone),
          _field('evmodel-field', _evModel, Strings.evModelLabel, _evError),
          _field('reg-field', _reg, Strings.regLabel, _regError, caps: TextCapitalization.characters),
          _field('upi-field', _upi, Strings.upiLabel, _upiError, type: TextInputType.emailAddress),
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: TextStyle(color: theme.colorScheme.error))),
          if (_message != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_message!)),
          FilledButton(
            key: const Key('save-profile'),
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
            onPressed: _canSave ? _save : null,
            child: const Text(Strings.saveProfile),
          ),
          const Divider(height: 32),
          ListTile(
            key: const Key('open-terms'),
            leading: const Icon(Icons.description_outlined),
            title: const Text(Strings.termsTitle),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => _open(Strings.termsTitle, Strings.termsBody),
          ),
          ListTile(
            key: const Key('open-privacy'),
            leading: const Icon(Icons.privacy_tip_outlined),
            title: const Text(Strings.privacyTitle),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => _open(Strings.privacyTitle, Strings.privacyBody),
          ),
          ListTile(
            key: const Key('open-grievance'),
            leading: const Icon(Icons.support_agent_outlined),
            title: const Text(Strings.grievanceTitle),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => _open(Strings.grievanceTitle, Strings.grievanceBody),
          ),
          const Divider(height: 32),
          OutlinedButton.icon(
            key: const Key('sign-out'),
            style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
            onPressed: () => widget.session.signOut(),
            icon: const Icon(Icons.logout),
            label: const Text(Strings.signOut),
          ),
          const SizedBox(height: 12),
          TextButton.icon(
            key: const Key('delete-account'),
            style: TextButton.styleFrom(foregroundColor: theme.colorScheme.error, minimumSize: const Size.fromHeight(52)),
            onPressed: _deleting ? null : _confirmDelete,
            icon: const Icon(Icons.delete_forever_outlined),
            label: const Text(Strings.deleteAccount),
          ),
        ],
      ),
    );
  }
}

/// Deleting an account cannot be undone, so the person must type the word.
class _DeleteDialog extends StatefulWidget {
  const _DeleteDialog();

  @override
  State<_DeleteDialog> createState() => _DeleteDialogState();
}

class _DeleteDialogState extends State<_DeleteDialog> {
  final _word = TextEditingController();

  @override
  void dispose() {
    _word.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text(Strings.deleteTitle),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(Strings.deleteBody),
            const SizedBox(height: 12),
            TextField(
              key: const Key('delete-word'),
              controller: _word,
              autocorrect: false,
              decoration: const InputDecoration(labelText: Strings.deleteTypePrompt),
              onChanged: (_) => setState(() {}),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text(Strings.cancelAction)),
        TextButton(
          key: const Key('confirm-delete'),
          onPressed: _word.text == Strings.deleteWord ? () => Navigator.pop(context, true) : null,
          child: const Text(Strings.deleteConfirm),
        ),
      ],
    );
  }
}
