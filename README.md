# Mira ✦ 미라

셀카와 코스프레 사진을 위한 오픈소스 웹 카메라입니다. 미라는 가칭입니다. 얼굴과 체형, 색감과 여러 효과를 한 번에 저장하고 링크나 파일로 공유할 수 있습니다.

[웹 데모](https://ore-o.github.io/mira-camera/) · [기획서](https://ore-o.github.io/mira-camera/plan.html) · [카메라 앱 비교 조사](https://ore-o.github.io/mira-camera/research.html) · [필터 규격](https://ore-o.github.io/mira-camera/format.html) · [통합 PDF](docs/Mira.pdf)

## 미라 0.5 · 마스크를 쓴 채로 보정하기

[마스크 착용 샘플](https://ore-o.github.io/mira-camera/?try=mask&lang=ko) · [다크 모드](https://ore-o.github.io/mira-camera/?theme=dark&lang=ko) · [모델과 배경 보호 안내](https://ore-o.github.io/mira-camera/plan.html#s10)

<p>
<img src="docs/shots/dark.jpg" width="30%" alt="다크 모드 홈">
<img src="docs/shots/mask.jpg" width="30%" alt="마스크 착용자의 얼굴 크기 조절">
<img src="docs/shots/protected.jpg" width="30%" alt="배경 보호를 켜고 허리 보정">
</p>

- **얼굴·체형 → 마스크**를 켜면 눈 위치를 기준으로 얼굴을 자동으로 찾습니다. 얼굴 모델이 놓치면 자세 모델의 눈 위치도 사용합니다. 얼굴의 크기 슬라이더는 폭과 길이를 같은 값으로 바꿉니다. 마스크 착용 여부를 분류하거나 가린 얼굴을 복원하지 않습니다.
- **배경 보호**는 사진과 라이브 화면에서 기본으로 켜집니다. 인물과 배경의 경계를 추정해 배경의 변형을 줄입니다. 움직임이 빠르거나 가발, 소품이 겹치면 오차가 생깁니다. 배경 보호가 불가능한 브라우저에서는 안내가 뜨며 일반 보정을 사용할 수 있습니다.
- **자동**은 얼굴·체형에서는 선택한 부위에 미리 정한 강도를 적용합니다. 뷰티는 선택한 사람에게 적용하며 마스크 모드에서는 블러셔를 생략합니다. 조정에서는 현재 사진 영역의 밝기와 색 분포를 분석합니다. 한 번에 되돌릴 수 있습니다.
- 홈의 달과 해 버튼으로 테마를 바로 전환할 수 있습니다. 설정의 **화면 테마**에서 시스템 설정, 라이트 모드, 다크 모드를 선택합니다. 사진을 보는 편집기는 어두운 배경을 유지합니다.

## 홈에서 편집까지

[한국어](https://ore-o.github.io/mira-camera/?lang=ko) · [English](https://ore-o.github.io/mira-camera/?lang=en) · [日本語](https://ore-o.github.io/mira-camera/?lang=ja) · [갤러리](https://ore-o.github.io/mira-camera/?page=gallery) · [프리셋](https://ore-o.github.io/mira-camera/?page=packs)

<p>
<img src="docs/shots/home.jpg" width="30%" alt="홈에서 사진 편집과 카메라 선택">
<img src="docs/shots/gallery.jpg" width="30%" alt="내 사진과 샘플 갤러리">
<img src="docs/shots/collection.jpg" width="30%" alt="프리셋 둘러보기">
</p>

- 홈에서 **사진 편집**을 누르거나, 얼굴·체형 등 원하는 도구를 먼저 누른 뒤 사진을 고릅니다. 사진을 여러 장 가져오면 한 장씩 골라 편집할 수 있습니다.
- 아래 아이콘을 옆으로 밀어 원하는 항목을 고릅니다. 슬라이더로 크게, ＋와 −로 한 단계씩 바꿉니다. 숫자를 누르면 해당 값이 초기화됩니다. 비교 버튼을 길게 누르면 원본을 잠깐 볼 수 있습니다.
- 홈에서 **이어서 편집**을 누르면 마지막 작업으로 돌아갑니다. 가져온 사진과 저장하지 않은 작업은 탭을 닫거나 새로고침하면 사라집니다. 기기의 원본은 유지됩니다.
- 홈 우측 상단의 지구본 또는 편집 화면의 **⋯ → 언어**에서 표시 언어를 바꿉니다. 언어 설정은 브라우저에 저장됩니다. 설명 문서는 한국어로 제공합니다.

홈 화면에 추가하면 지원하는 모바일 브라우저에서 독립된 창으로 열립니다. 웹 앱이므로 처음 열거나 새로고침할 때는 네트워크에 연결해 주세요.

## 단체 사진

[두 사람을 따로 보정해 보기](https://ore-o.github.io/mira-camera/?try=duo)

뷰티·얼굴·체형 또는 프리셋 도구에서 여러 명이 보이면 얼굴이나 아래 썸네일을 누르세요. 분홍색 번호가 선택한 사람입니다. 다른 사람으로 옮겨도 먼저 한 보정이 남습니다. 썸네일 옆 초기화는 선택한 사람에게만 적용됩니다.

프리셋은 기본적으로 그 사람의 뷰티와 얼굴·체형만 바꿉니다. ‘색·효과 포함’을 체크하면 사진 전체의 색과 장식 효과도 바뀝니다. 공유할 때는 선택한 사람의 설정과 공통 색·효과를 하나의 미라 v2 파일로 담습니다. 다른 사람의 설정이나 추적 번호는 포함되지 않습니다.

<p>
<img src="docs/shots/duo.jpg" width="30%" alt="두 사람 중 첫 번째 얼굴을 선택한 화면">
<img src="docs/shots/duo-body.jpg" width="30%" alt="두 번째 인물의 부위 보정">
<img src="docs/shots/duo-presets.jpg" width="30%" alt="인물 프리셋과 전체 색·효과 선택">
</p>

## 시작하기

[체리 스타 · 얼굴 효과 열기](https://ore-o.github.io/mira-camera/?try=face) · [밤의 기사 · 전신 보정 열기](https://ore-o.github.io/mira-camera/?try=body)

1. 홈에서 사진 편집을 눌러 내 사진 또는 샘플을 고릅니다. 카메라를 누르면 바로 촬영을 시작할 수 있습니다. 카메라는 HTTPS 또는 localhost에서 권한을 허용해야 합니다.
2. 12가지 색 필터를 골라 강도를 바꿉니다. 필터 패널의 사진 아이콘으로 표지 대신 현재 사진에서 각 색을 미리 봅니다. 얼굴·체형에서 얼굴, 눈, 턱선, 코, 입술, 어깨, 가슴, 허리, 골반, 팔, 허벅지, 종아리의 폭과 길이, 범위를 따로 조절합니다. 위치가 맞지 않으면 눌러서 고정하고 조준점 아이콘으로 자동 위치를 복원합니다.
3. 원본 비교와 되돌리기로 확인하고 우측 상단 저장에서 JPG 사본을 다운로드합니다. 긴 변 최대 2,560픽셀입니다.
4. 카메라를 켠 뒤 무음 녹화를 누르면 같은 보정을 영상으로 남길 수 있습니다. 기기에 따라 MP4 또는 WebM으로 저장하며 마이크를 사용하지 않습니다.
5. 프리셋 → 지금 보정 저장에서 이름을 정합니다. 내 프리셋에 저장하거나 링크 복사, 공유 또는 파일로 보냅니다. 얼굴·체형 포함 여부를 선택합니다. [예제 전체 프리셋](docs/examples/knight.json)은 부위 설정과 두 효과를 함께 담습니다.
6. 색만 공유하려면 필터 랩의 JSON 또는 CUBE를 사용합니다. 여섯 가지 값을 조절해 미라 JSON 또는 3D CUBE로 저장하고 위쪽 화살표에서 다시 엽니다. [예제 JSON](docs/examples/apricot.json)과 [예제 LUT](docs/examples/apricot.cube)로 시작할 수 있습니다.

<p>
<img src="docs/shots/camera.jpg" width="23%" alt="카메라">
<img src="docs/shots/body.jpg" width="23%" alt="허벅지 자동 추적">
<img src="docs/shots/beauty.jpg" width="23%" alt="블러셔와 눈밑 펄">
<img src="docs/shots/sharing.jpg" width="23%" alt="프리셋 저장과 공유">
</p>

## 범위와 개인정보

사진과 영상은 브라우저에서 처리합니다. 앱은 사진과 영상, 자동으로 인식한 좌표를 서버로 보내지 않습니다. 계정 없이 로컬 저장소에 즐겨찾기와 프리셋을 저장합니다. 설정을 담은 링크는 누구나 읽을 수 있습니다. 수동 지정 위치는 얼굴·체형 포함을 선택하면 함께 공유됩니다. CUBE를 포함한 프리셋은 파일로만 공유합니다. 로컬 저장 용량이 부족한 경우 파일로 백업하세요.

사진과 실시간 카메라에서 최대 4명의 위치를 추정합니다. 현재 장면에서 감지한 위치와 움직임, 주변 색을 이용해 번호를 연결합니다. 가발과 옷이 비슷하거나 사람이 겹치거나 오래 사라지면 번호가 바뀔 수 있습니다. 직접 지정한 점은 화면에 고정됩니다. 기준점을 찾지 못한 곳에는 자동 변형을 적용하지 않습니다. 가림이나 빠른 동작에는 오차가 생기며 타원 안의 의상과 배경도 휠 수 있습니다. 카메라 영상은 미리보기 크기인 긴 변 최대 720px로 무음 저장합니다. 기존 동영상 불러오기, 마이크, 타사 앱 전용 효과 파일은 지원하지 않습니다. [기획서](docs/plan.md)에서 다음 목표를 확인할 수 있습니다.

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
npm run check:people
npm run check:ui
npm run check:smart
npm run screens
npm run docs
node scripts/pdf.js
cp output/pdf/Mira.pdf docs/Mira.pdf
```

핵심 파일은 색 변환 및 파일 형식의 [color.js](docs/color.js), 사진 처리의 [renderer.js](docs/renderer.js), 편집과 카메라 제어의 [app.js](docs/app.js), 홈 및 갤러리의 [library.js](docs/library.js), 번역과 언어 선택의 [locale.js](docs/locale.js)입니다. 새 필터를 제안할 때는 권한이 있는 예제, 사용 조건, 예상 결과와 실패 사례를 적어 주세요. 개인 사진 없이 합성 샘플로 재현할 수 있습니다.

자동 추적과 배경 분리는 [Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web)와 [Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web), [Image Segmenter](https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter)를 별도 워커에서 순차 실행합니다. 얼굴은 3.58 MiB, 자세는 사진용 Full 8.96 MiB, 실시간용 Lite 5.51 MiB이며 인물 분리용 Selfie Segmenter는 244 KiB입니다. 파일 크기는 실행 메모리와 다르며 공통 WebAssembly 런타임이 별도로 필요합니다. 최초 사용 시 필요한 파일만 같은 호스트에서 읽습니다. 브라우저에서 워커나 모델을 실행할 수 없는 경우 직접 위치를 지정합니다. 실시간 성능은 기기에 따라 다릅니다.

## 라이선스

MediaPipe Tasks Vision 0.10.35, Face Landmarker 및 Pose Landmarker Full·Lite, Selfie Segmenter 모델에는 [별도의 Apache 2.0 라이선스](docs/vendor/mediapipe/LICENSE.txt)가 적용됩니다. [원본 배포처와 고지](docs/vendor/mediapipe/NOTICE.txt)를 함께 포함합니다.

코드·문서·예제는 [MIT](LICENSE)입니다. Pretendard는 [SIL OFL 1.1](docs/assets/OFL.txt)을 따릅니다. 인물은 모두 이 데모를 위해 생성한 가상의 성인입니다. [생성 도구와 프롬프트](docs/assets/PROMPTS.md)를 공개합니다. 타사 앱의 소개 화면은 연구에 사용하고 해당 출처를 보고서에 링크했습니다.
