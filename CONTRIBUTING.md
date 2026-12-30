# 미라에 기여하기

작은 개선이나 번역 수정도 환영해요. 버그를 알려 주실 때는 사용한 기기와 브라우저, 눌렀던 버튼, 어떤 결과를 기대했는지 적어 주세요. 개인 사진을 올리지 않고 tests/fixtures의 테스트 사진으로 같은 현상을 보여 주면 함께 확인하기 쉬워요.

## 직접 실행하기

배포 단위는 정적 파일이 담긴 `docs/`입니다. 앱 실행에 별도 빌드나 API 키는 필요 없습니다.

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory docs
```

브라우저에서 [로컬 데모](http://127.0.0.1:4173/)를 엽니다. 카메라는 보안 컨텍스트를 사용합니다. 휴대폰에서는 HTTPS 주소를 기본 브라우저로 열어 주세요.

## 기여와 검증

Node.js 22 이상, npm, Chrome을 사용합니다. 위 서버가 실행 중인 상태에서 차례대로 실행합니다. 브라우저 검사는 가상 카메라와 빈 테스트 프로필을 사용하며 기획서용 화면을 다시 캡처합니다.

```sh
npm ci
npm test
npm run check:presets
npm run check:sharing
npm run check:people
npm run check:camera
npm run check:ui
npm run check:imports
npm run check:smart
npm run check:sculpt
npm run check:workflow
npm run check:picker
MIRA_SHOTS_DIR=docs/shots npm run check:mesh
npm run screens
npm run docs
node scripts/pdf.js
cp output/pdf/Mira.pdf docs/Mira.pdf
```

`npm run bench:mesh`로 같은 합성 이미지에서 허리와 양쪽 허벅지 변형 시간을 비교할 수 있습니다. 타원과 메쉬는 같은 슬라이더 값에서 이동량이 다릅니다. 각 조건에서 12회 예열 뒤 60회의 중앙값과 95백분위 시간을 표시합니다. 모델 추론, 카메라 입력, 색 변환, 화면 표시를 제외한 Node.js 측정이므로 휴대폰의 전체 프레임 시간과는 다릅니다.

핵심 파일은 색 변환 및 파일 형식의 [color.js](docs/color.js), 사진 처리의 [renderer.js](docs/renderer.js), 편집과 카메라 제어의 [app.js](docs/app.js), 홈 및 갤러리의 [library.js](docs/library.js), 번역과 언어 선택의 [locale.js](docs/locale.js)입니다. 새 필터를 제안할 때는 권한이 있는 예제, 사용 조건, 예상 결과와 실패 사례를 적어 주세요. 개인 사진 없이 합성 샘플로 재현할 수 있습니다.

자동 추적과 배경 분리는 [Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web)와 [Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web), [Image Segmenter](https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter)를 별도 워커에서 순차 실행합니다. 얼굴은 3.58 MiB, 자세는 사진용 Full 8.96 MiB, 실시간용 Lite 5.51 MiB이며 인물 분리용 Selfie Segmenter는 244 KiB입니다. 파일 크기는 실행 메모리와 다르며 공통 WebAssembly 런타임이 별도로 필요합니다. 최초 사용 시 필요한 파일만 같은 호스트에서 읽습니다. 브라우저에서 워커나 모델을 실행할 수 없는 경우 직접 위치를 지정합니다. 실시간 성능은 기기에 따라 다릅니다.

## 필터와 글꼴을 바꾸려면

- `docs/lut.js`는 색상표, `docs/effect-package.js`는 압축을 푼 장면의 데이터 필드만 읽어요. `docs/vendor/fzstd/index.js`는 npm `fzstd@0.1.1`의 `esm/index.mjs`를 그대로 보관한 파일이에요. 외부 효과의 스크립트를 불러오지 마세요.
- 색감은 `docs/stocks.js`, 피부는 `docs/retouch.js`, 렌즈는 `docs/lenses.js`에서 고쳐요. 예전 공유 링크를 위해 이미 공개한 색 변환 ID는 유지해 주세요.
- 글꼴에는 미라에서 쓰는 문자만 담았어요. `fonttools`와 `brotli`가 있는 Python에서 `python3 scripts/subset-font.py 경로/PretendardVariable.woff2`를 실행해 다시 만들 수 있어요. 원본은 [Pretendard](https://github.com/orioncactus/pretendard)이며, 저장소의 이전 버전 `v0.8.1:docs/assets/pretendard.woff2`에서도 찾을 수 있어요. 새 이름은 Mira UI Subset이에요.
- `tests/fixtures`의 합성 사진은 격리된 테스트에서만 사용해요. 예시 사진을 앱 리소스나 APK에 추가하지 마세요.

## Android에서 확인하기

[Android 빌드 안내](android/README.md)에 필요한 도구와 서명 방법을 적어 두었습니다. 다른 사람의 사진, 서명 키, 비밀번호, 로컬 테스트 결과물은 커밋하지 마세요.

## 라이선스

MediaPipe Tasks Vision 0.10.35, Face Landmarker 및 Pose Landmarker Full·Lite, Selfie Segmenter 모델에는 [별도의 Apache 2.0 라이선스](docs/vendor/mediapipe/LICENSE.txt)가 적용됩니다. [원본 배포처와 고지](docs/vendor/mediapipe/NOTICE.txt)를 함께 포함합니다.

코드·문서·예제는 [MIT](LICENSE)입니다. Pretendard는 [SIL OFL 1.1](docs/assets/OFL.txt)을 따릅니다. 인물은 모두 이 데모를 위해 생성한 가상의 성인입니다. [생성 도구와 프롬프트](docs/assets/PROMPTS.md)를 공개합니다. 타사 앱의 소개 화면은 연구에 사용하고 해당 출처를 보고서에 링크했습니다.
