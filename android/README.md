# 미라 Android

Android 10 이상에서 실행하는 미리보기 앱이에요. 웹 편집기와 모델을 APK에 담아 설치한 뒤에는 네트워크 연결 없이 사진을 편집할 수 있어요. 기획서는 외부 브라우저에서 열립니다.

- 갤러리에서는 시스템 선택기로 고른 파일만 받아요. 처음 카메라를 열 때 카메라 권한을 물어요.
- 사진은 `Pictures/Mira`, 영상은 `Movies/Mira`, 프리셋과 색상표는 `Download/Mira`에 저장해요.
- 사진이나 무음 영상을 찍고 **갤러리에 저장**을 누르면 옆에 공유 버튼이 나타나요. 받을 앱과 상대는 Android 공유 메뉴에서 직접 골라요. 공유를 취소해도 파일은 남고 같은 화면에서 다시 보내면 저장한 사본을 그대로 써요.
- 프리셋은 링크로 보낼 수 있어요.
- 3D CUBE가 들어간 프리셋은 **공유**를 누르면 JSON 파일을 `Download/Mira`에 저장하고 공유 메뉴를 열어요. 취소해도 파일은 남아요. 창을 닫지 않고 다시 공유하면 같은 파일을 써요. 이름이나 얼굴·체형 포함 여부를 바꾸면 새 파일을 만들어요.
- 편집에 사용하는 Android System WebView는 최신 버전을 권장해요. 카메라와 영상 인코더 지원은 기기에 따라 달라요.
- 앱이 종료되기 전에 사본을 저장해 주세요. 프리셋은 앱 데이터에 남으니 앱을 지우기 전에는 파일로 백업해 두세요.

## 직접 빌드하기

JDK 17, Android SDK Platform 35, Build Tools 35.0.0, Python 3, Node.js, OpenSSL이 필요해요. macOS와 Linux에서 SDK 경로를 `ANDROID_HOME`으로 지정한 뒤 저장소 루트에서 실행하세요.

```sh
bash android/build.sh
```

결과물은 `output/android/`에 생겨요. 기본 빌드는 매번 새 테스트 키를 만들기 때문에 이전에 설치한 앱을 바로 업데이트할 수 없어요. 계속 사용할 빌드라면 저장소 바깥에 개인 키를 만들어 두세요. 별칭은 `mira`여야 해요.

```sh
export MIRA_KEYSTORE="$HOME/mira-private/preview.p12"
mkdir -p "$(dirname "$MIRA_KEYSTORE")"
keytool -genkeypair -alias mira -keyalg RSA -keysize 3072 -validity 10950 \
  -keystore "$MIRA_KEYSTORE" -storetype PKCS12 -dname "CN=Mira preview"
read -r -s -p 'Signing password ' MIRA_PASSWORD
export MIRA_PASSWORD
bash android/build.sh
unset MIRA_PASSWORD
```

APK에는 웹 편집기, 예제 에셋, 모델과 라이선스만 담아요. 개발자 문서, 스크린샷, 로컬 테스트 파일, 서명 키는 포함하지 않아요. 저장소의 **Android emulator check** 워크플로는 별도 임시 키로 빌드해요. 전용 가상 기기에서 샘플 사진, CUBE 프리셋, 가상 카메라 녹화 결과를 저장하고 공유 메뉴를 열었다 닫아요. 개인 휴대폰에는 연결하지 않아요.
