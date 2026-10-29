import 'dart:async';

import 'package:amppark/audio/speaker.dart';
import 'package:amppark/widgets/listen_button.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/fakes.dart';

Widget _app(Widget child, {Speaker? speaker}) {
  final page = Scaffold(body: Center(child: child));
  return MaterialApp(home: speaker == null ? page : SpeakerScope(speaker: speaker, child: page));
}

void main() {
  testWidgets('a tap reads the text aloud once, with money made speakable', (tester) async {
    final speaker = FakeSpeaker();
    await tester.pumpWidget(_app(const ListenButton(text: 'Total ₹35.00'), speaker: speaker));
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    expect(speaker.spokenTexts, ['Total 35 rupees']);
  });

  testWidgets('a second tap while it is speaking stops it', (tester) async {
    final speaker = FakeSpeaker()..gate = Completer<void>();
    await tester.pumpWidget(_app(const ListenButton(text: 'Hello'), speaker: speaker));
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    expect(find.byIcon(Icons.stop_circle_outlined), findsOneWidget);
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    expect(speaker.stops, 1);
    expect(speaker.spokenTexts, hasLength(1));
    expect(find.byIcon(Icons.volume_up), findsOneWidget);
  });

  testWidgets('after it has finished speaking a tap speaks again instead of stopping', (tester) async {
    final speaker = FakeSpeaker()..gate = Completer<void>();
    await tester.pumpWidget(_app(const ListenButton(text: 'Hello'), speaker: speaker));
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    speaker.gate!.complete();
    await tester.pump();
    expect(find.byIcon(Icons.volume_up), findsOneWidget);
    speaker.gate = null;
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    expect(speaker.spokenTexts, ['Hello', 'Hello']);
    expect(speaker.stops, 0);
  });

  testWidgets('a speech that was stopped does not flip the next one back to idle when it finally ends', (tester) async {
    final speaker = FakeSpeaker();
    final first = Completer<void>();
    speaker.gate = first;
    await tester.pumpWidget(_app(const ListenButton(text: 'Hello'), speaker: speaker));
    await tester.tap(find.byType(ListenButton)); // speaking #1
    await tester.pump();
    await tester.tap(find.byType(ListenButton)); // stop
    await tester.pump();
    final second = Completer<void>();
    speaker.gate = second;
    await tester.tap(find.byType(ListenButton)); // speaking #2
    await tester.pump();
    first.complete(); // #1 ends late
    await tester.pump();
    expect(find.byIcon(Icons.stop_circle_outlined), findsOneWidget, reason: '#2 is still speaking');
  });

  testWidgets('leaving the screen while speaking stops the speech', (tester) async {
    final speaker = FakeSpeaker()..gate = Completer<void>();
    await tester.pumpWidget(_app(const ListenButton(text: 'Hello'), speaker: speaker));
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    await tester.pumpWidget(_app(const SizedBox(), speaker: speaker));
    expect(speaker.stops, 1);
  });

  testWidgets('without a speaker in scope it does nothing and does not crash', (tester) async {
    await tester.pumpWidget(_app(const ListenButton(text: 'Hello')));
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    expect(tester.takeException(), isNull);
  });

  testWidgets('it is labelled Listen for screen readers and is a comfortable target', (tester) async {
    await tester.pumpWidget(_app(const ListenButton(text: 'Hello'), speaker: FakeSpeaker()));
    expect(tester.getSemantics(find.byType(ListenButton)), isSemantics(tooltip: 'Listen', isButton: true));
    expect(tester.getSize(find.byType(IconButton)).shortestSide, greaterThanOrEqualTo(48));
  });
}
