import 'package:flutter/material.dart';

import '../audio/speaker.dart';
import '../strings.dart';
import '../util/speech.dart';

/// A speaker button that reads [text] aloud; a second tap stops it. Does nothing when no [SpeakerScope] is above it.
class ListenButton extends StatefulWidget {
  const ListenButton({super.key, required this.text});

  final String text;

  @override
  State<ListenButton> createState() => _ListenButtonState();
}

class _ListenButtonState extends State<ListenButton> {
  Speaker? _speaker;
  bool _speaking = false;
  int _run = 0; // tells a speech that was stopped from the one that replaced it

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _speaker = SpeakerScope.maybeOf(context);
  }

  @override
  void dispose() {
    if (_speaking) _speaker?.stop();
    super.dispose();
  }

  Future<void> _toggle() async {
    final speaker = _speaker;
    if (speaker == null) return;
    if (_speaking) {
      _run++;
      setState(() => _speaking = false);
      await speaker.stop();
      return;
    }
    final run = ++_run;
    setState(() => _speaking = true);
    try {
      await speaker.speak(spoken(widget.text));
    } finally {
      if (mounted && _run == run) setState(() => _speaking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return IconButton(
      iconSize: 28,
      tooltip: _speaking ? Strings.stopListening : Strings.listen,
      icon: Icon(_speaking ? Icons.stop_circle_outlined : Icons.volume_up),
      onPressed: _toggle,
    );
  }
}
