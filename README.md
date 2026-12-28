# Mira ✦ 미라

셀카와 코스프레 사진을 위한 오픈소스 웹 카메라입니다. 미라는 가칭입니다. 같은 색 설정을 휴대폰과 컴퓨터 사이에 파일로 옮길 수 있습니다.

[웹 데모](https://ore-o.github.io/mira-camera/) · [기획서](https://ore-o.github.io/mira-camera/plan.html) · [카메라 앱 비교 조사](https://ore-o.github.io/mira-camera/research.html) · [필터 규격](https://ore-o.github.io/mira-camera/format.html) · [통합 PDF](docs/Mira.pdf)

![미라 데스크톱 카메라](docs/shots/desktop.jpg)

## 한 장 편집하기

1. 셔터 왼쪽에서 내 사진이나 샘플을 고릅니다. 오른쪽 카메라 아이콘으로 실시간 촬영을 시작할 수도 있습니다. 카메라는 HTTPS 또는 localhost에서 권한을 허용해야 합니다.
2. 12가지 색 필터를 골라 강도를 바꿉니다. 필터 패널의 사진 아이콘으로 표지 대신 현재 사진에서 각 색을 미리 봅니다. 체형은 바꿀 곳을 직접 눌러 범위와 폭, 길이를 조절합니다.
3. 원본 비교와 되돌리기로 확인하고 우측 상단 저장에서 JPG 사본을 다운로드합니다. 긴 변 최대 2,560픽셀입니다.
4. 필터 랩은 색만 다룹니다. 여섯 가지 값을 조절해 미라 JSON 또는 3D CUBE로 저장하고 위쪽 화살표에서 다시 엽니다. [예제 JSON](docs/examples/apricot.json)과 [예제 LUT](docs/examples/apricot.cube)로 시작할 수 있습니다.

<p>
<img src="docs/shots/camera.jpg" width="23%" alt="카메라">
<img src="docs/shots/body.jpg" width="23%" alt="수동 체형 보정">
<img src="docs/shots/stars.jpg" width="23%" alt="별빛 효과">
<img src="docs/shots/lab.jpg" width="23%" alt="필터 랩">
</p>

## 범위와 개인정보

웹 프로토타입입니다. 카메라와 사진을 브라우저 안에서 처리합니다. 앱은 사진을 서버에 보내지 않습니다. 저장한 JSON 설정과 즐겨찾기는 브라우저의 로컬 저장소에, 불러온 CUBE는 현재 탭에 남습니다. 앱이 닫히거나 새로고침되면 사진과 편집 내역은 사라집니다.

뷰티는 전체 화면의 부드러움과 광채를 조절합니다. 체형 도구는 타원 안 배경도 변형합니다. 얼굴 추적, 배경 보호, 동영상, 전용 플랫폼 효과의 직접 호환, 네이티브 앱은 이후 검토 대상입니다. [기획서 원본](docs/plan.md)에 시험 범위와 다음 목표가 있습니다.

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
npm run screens
npm run docs
node scripts/pdf.js
cp output/pdf/Mira.pdf docs/Mira.pdf
```

핵심 파일은 색 변환 및 파일 형식의 [color.js](docs/color.js), 사진 처리의 [renderer.js](docs/renderer.js), 화면과 카메라 제어의 [app.js](docs/app.js)입니다. 새 필터를 제안할 때는 권한이 있는 예제, 사용 조건, 예상 결과와 실패 사례를 적어 주세요. 개인 사진 없이 합성 샘플로 재현할 수 있습니다.

## 라이선스

코드·문서·예제는 [MIT](LICENSE)입니다. Pretendard는 [SIL OFL 1.1](docs/assets/OFL.txt)을 따릅니다. 인물은 모두 이 데모를 위해 생성한 가상의 성인입니다. [생성 도구와 프롬프트](docs/assets/PROMPTS.md)를 공개합니다. 타사 앱의 소개 화면은 연구에 사용하고 해당 출처를 보고서에 링크했습니다.
