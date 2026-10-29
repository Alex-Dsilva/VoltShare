import 'package:amppark/app.dart';
import 'package:amppark/config.dart';
import 'package:amppark/strings.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('the app starts and shows its name', (tester) async {
    await tester.pumpWidget(AmpParkApp(
      config: AppConfig(apiBase: 'http://10.0.2.2:5000', devAuth: true, isRelease: false),
    ));
    expect(find.text(Strings.appName), findsOneWidget);
  });
}
