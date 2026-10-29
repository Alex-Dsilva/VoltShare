import 'package:flutter/widgets.dart';
import 'package:flutter_tts/flutter_tts.dart';

abstract class Speaker {
  /// Completes when the speech has finished or was stopped.
  Future<void> speak(String text);

  Future<void> stop();
}

/// The phone's own text-to-speech voice (free, works offline), in Indian English at a slower pace.
class TtsSpeaker implements Speaker {
  final _tts = FlutterTts();
  late final Future<void> _ready = _setUp();

  Future<void> _setUp() async {
    await _tts.setLanguage('en-IN');
    await _tts.setSpeechRate(0.45);
    await _tts.awaitSpeakCompletion(true);
  }

  @override
  Future<void> speak(String text) async {
    try {
      await _ready;
      await _tts.speak(text);
    } on Object {
      // shortcut: a phone with no text-to-speech voice stays silent, add a message if drivers report it.
    }
  }

  @override
  Future<void> stop() async {
    try {
      await _tts.stop();
    } on Object {
      // Nothing to stop.
    }
  }
}

/// Makes a [Speaker] available to every Listen button below it. No scope means the buttons do nothing.
class SpeakerScope extends InheritedWidget {
  const SpeakerScope({super.key, required this.speaker, required super.child});

  final Speaker speaker;

  static Speaker? maybeOf(BuildContext context) => context.dependOnInheritedWidgetOfExactType<SpeakerScope>()?.speaker;

  @override
  bool updateShouldNotify(SpeakerScope oldWidget) => speaker != oldWidget.speaker;
}
