import 'package:amppark/config.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('release build refuses dev auth', () {
    expect(
      () => AppConfig(apiBase: 'https://api.example.com', devAuth: true, isRelease: true),
      throwsStateError,
    );
  });

  test('release build refuses a plain http API', () {
    expect(
      () => AppConfig(apiBase: 'http://api.example.com', devAuth: false, isRelease: true),
      throwsArgumentError,
    );
  });

  test('debug build accepts dev auth over http', () {
    final config = AppConfig(apiBase: 'http://10.0.2.2:5000', devAuth: true, isRelease: false);
    expect(config.devAuth, isTrue);
    expect(config.apiBase, 'http://10.0.2.2:5000');
  });

  test('defaults to firebase auth', () {
    expect(AppConfig.fromEnvironment().devAuth, isFalse);
  });

  test('the Google server client id is optional and null by default', () {
    expect(AppConfig.fromEnvironment().googleServerClientId, isNull);
  });
}
