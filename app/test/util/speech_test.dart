import 'package:amppark/util/speech.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('whole rupees drop the paise', () {
    expect(spoken('Total ₹35.00'), 'Total 35 rupees');
  });

  test('one rupee is singular', () {
    expect(spoken('₹1.00'), '1 rupee');
  });

  test('rupees and paise are both said', () {
    expect(spoken('₹35.50'), '35 rupees 50 paise');
    expect(spoken('₹35.05'), '35 rupees 5 paise');
  });

  test('paise alone', () {
    expect(spoken('₹0.50'), '50 paise');
  });

  test('thousands separators are dropped, Indian grouping included', () {
    expect(spoken('₹1,250.00'), '1250 rupees');
    expect(spoken('₹1,25,000.00'), '125000 rupees');
  });

  test('a whole amount with no decimals is read too', () {
    expect(spoken('₹40'), '40 rupees');
  });

  test('/hr is said as per hour', () {
    expect(spoken('₹40.00/hr charging'), '40 rupees per hour charging');
  });

  test('several amounts in one sentence, and a middle dot becomes a pause', () {
    expect(
      spoken('₹35.00/hr charging + ₹25.00/hr parking · ₹250.00 overnight pass'),
      '35 rupees per hour charging + 25 rupees per hour parking. 250 rupees overnight pass',
    );
  });

  test('text without money is unchanged', () {
    expect(spoken('Sri Ganesh Dhaba, 1.5 km away'), 'Sri Ganesh Dhaba, 1.5 km away');
  });
}
