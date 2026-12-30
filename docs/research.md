# 셔터와 편집기 사이

셀카 앱 5종의 공개 화면 30장과 Instagram, TikTok, Lens Studio의 제작 흐름을 살펴봤다. 먼저 시험할 가설은 간단하다. **필터를 고르는 손과 촬영하는 손이 같은 곳에 머물면, 좋은 표정을 놓칠 일이 줄어들까?** 두 번째 가설은 한 번 만든 색을 다른 기기와 사진에서도 꺼내 쓸 수 있으면 행사 사진을 고르는 시간이 줄어든다는 것이다.

## 무엇을 어떻게 봤나

2026년 12월 28일에 미국 App Store의 iPhone용 첫 소개 이미지 여섯 장씩을 제품별로 나란히 놓고 비교했다. 아래 번호는 확인한 당시의 노출 순서다. 상단의 확정 동작, 사진이 차지하는 영역, 조절 막대와 셔터가 남는지, 선택을 취소하는 방법을 기록했다. 공식 설명과 튜토리얼로 동작을 교차 확인했다. 마케팅 이미지에는 합성된 전후 비교도 있어 실제 탭 수나 처리 속도는 추정하지 않았다. 가입·결제 후 실기 테스트는 하지 않았다. 원본은 각 링크에서 볼 수 있다. 공개 저장소의 화면 예시는 직접 만든 미라 데모만 담았다.

## 1. 메이투에서 사진 한 장을 다루는 법

[Meitu의 화면 1–6](https://apps.apple.com/us/app/meitu-photo-video-editor/id416048305)에서 인물 편집은 큰 사진 아래에 템플릿, 편집, 색 조정, 필터 등이 한 줄로 놓인다. 오른쪽 위에는 저장이 있다. 3번 지우개 화면에서는 브러시 크기와 선택 방식이 아래 패널로 들어온다. 사진 위의 작은 확대창은 손끝에 가린 부분을 보여 준다. 패널 양 끝의 취소와 적용이 작업 단위를 정한다. 이때 적용은 도구를 닫는 동작이고, 저장은 파일을 만드는 동작이다.

4번의 윤곽 편집은 더 복잡하다. 얼굴 부위, 세부 형태, 강도를 나누고 배경 고정 스위치와 되돌리기를 사진 바로 아래 둔다. 5번 스타일 선택은 결과를 그림으로 훑게 한다. 2번의 영상 타임라인과 6번의 콜라주 격자는 다른 과업이라 별도 화면이 자연스럽다. 한 화면에 이들 도구를 모두 늘어놓으면 촬영 직전에 무엇을 눌러야 하는지 흐려진다.

[Google Play 기능 설명](https://play.google.com/store/apps/details?id=com.mt.mtxx.mtxx)은 체형·다리 길이·허리, 얼굴 설정 재사용, 지우개를 안내한다. [BEAUTY321의 실제 편집 예](https://www.beauty321.com/post/67993)에서는 같은 사진에 필터를 고른 뒤 빛 조절로 넘어가 플래시 강도를 손본다. 이 흐름은 **룩 선택 → 부족한 부분만 조정 → 원본 확인 → 사본 저장**으로 옮길 수 있다. 가발 끝이나 검집처럼 곧은 물체가 있는 사진은 자동 보정의 실패를 확인하기 좋은 시험 자료다.

**눈매 조절을 나누는 기준**도 살펴봤다. [메이투 커뮤니티의 편집 예시](https://show.meitu.com/detail-static/6697367569991485152?feed_id=6697367569991485152)에서는 눈 전체 크기, 세로·가로 길이, 위치, 기울기를 나누어 조절한다. [YouCam Makeup의 공식 설명](https://www.perfectcorp.com/consumer/blog/selfie-editing/make-eyes-bigger-on-photo)에는 두 눈 사이 간격도 따로 나온다. 공개 자료로 확인한 범위는 조절 항목과 사용 순서까지다. 미라에서는 [눈 크기와 눈 폭을 따로 저장](index.html?try=eyes&lang=ko)하고, 눈을 덮는 정점은 숨겼다. 홍채 주변에서 변형을 줄이는 방식은 미라에서 구현해 시험했다.

## 2. 같은 셀카, 다른 출발점

|공식 화면|관찰한 동작과 배치|미라에서 시험할 결정|
|---|---|---|
|[B612](https://apps.apple.com/us/app/b612-ai-photo-video-editor/id904209370) 2·3·6|촬영 설정은 위에서 열리고 셔터는 가운데 남는다. 스타일은 여러 줄, 일반 필터는 한 줄이다. 제품 설명에 직접 제작과 공유가 있다.|촬영 중엔 한 줄로 넘긴다. 제작은 이름을 붙이고 파일로 내보내는 별도 화면으로 둔다.|
|[SODA](https://apps.apple.com/us/app/soda-natural-beauty-camera/id1437880869) 4–6|일반 카메라에서 셔터 양쪽에 스타일·보정·필터가 있다. 필터 목록에서도 작은 원형 셔터가 보인다. 같은 인물의 네 가지 색을 비교한다.|목록을 닫지 않고 촬영한다. 취향을 고를 때 같은 사진의 색 차이를 볼 수 있게 한다.|
|[SNOW](https://apps.apple.com/us/app/snow-ai-profile/id1022267439) 1·3·5·6|플래시 강도, 브러시 크기처럼 서로 다른 값을 비슷한 가로 막대로 조절한다. 필름은 상단 분류와 하단 썸네일로 찾는다.|막대 옆에 지금 바꾸는 값과 숫자를 남긴다. 마지막으로 사용한 룩은 다시 찾기 쉽게 한다.|
|[BeautyPlus](https://apps.apple.com/us/app/beautyplus-selfie-photo-editor/id622434129) 1·2·4·6|조명은 색 견본과 밝기, 메이크업은 얼굴 썸네일, 야간은 전후 화면으로 설명한다. 콜라주는 완성 사진의 격자다.|색과 모양은 그림으로, 정확한 강도는 숫자로 전달한다. 원본 비교 중에는 도구가 사진을 가리지 않게 한다.|

[BeautyPlus 체형 튜토리얼](https://www.beautyplus.com/academy/reshape-your-body-in-photos-and-being-a-10)은 자동과 수동 방식을 구별한다. 가려진 허리나 넓은 소매를 알고리즘이 잘못 인식할 때 사용자가 직접 범위를 지정할 수 있어야 한다. 첫 버전에서는 움직이는 범위를 타원으로 표시하고 강도 0에서 시작한다. 이 범위 안의 배경도 함께 휘므로 배경 보호라고 부를 수 없다.

## 3. 효과를 발견하는 사람과 만드는 사람

[Instagram의 사진 필터 공개 자료](https://about.fb.com/news/2023/11/new-ways-to-create-content-on-instagram/)에는 사진과 여러 장 게시물의 분위기를 바꾸는 필터, 카메라 롤 미리보기, 확대와 검색이 함께 소개된다. [Reels 출시 당시 설명](https://about.fb.com/news/2020/08/introducing-instagram-reels/)에서는 촬영 도구에 효과 갤러리와 타이머가 들어갔다. 출시 당시 사례로만 참고했다. 현재 외부 제작자의 배포 경로를 보장하는 근거로 쓰지 않았다.

[Later의 TikTok 조작 화면](https://later.com/blog/tiktok-filters/)을 보면 녹화 버튼 옆 효과를 열면 분류와 그림 격자가 올라온다. 색 필터는 별도의 강도 조절로 접근한다. [TikTok의 편집 안내](https://support.tiktok.com/en/using-tiktok/creating-videos/editing-posting-and-deleting?lang=en)에는 촬영하거나 올린 동영상에 효과를 더하는 과정도 있다. 처음부터 색, 스티커, 추적을 전부 ‘필터’ 한 가지로 저장하면 낯선 파일을 열 때 무엇이 작동할지 설명하기 어렵다.

|만드는 재료|무엇이 있어야 보이나|교환 방향|
|---|---|---|
|색보정표(LUT)|입력 색을 출력 색으로 대응시키는 표. [Effect House 필터](https://effecthouse.tiktok.com/learn/guides/workspace/objects/post-effect/filter)는 렌더된 화면에 LUT 텍스처를 적용한다.|사용 권한이 있는 3D CUBE를 먼저 읽는다. 플랫폼마다 이미지 배열과 색 공간이 달라 대조표 검증이 필요하다.|
|얼굴 스티커|[Effect House Face Sticker](https://effecthouse.tiktok.com/learn/guides/workspace/objects/face-effects/face-sticker)는 얼굴에 붙일 위치와 텍스처가 필요하다.|위치가 고정된 그림과 얼굴을 따라가는 그림을 구분한다. 향후 기준점 이름, 크기, 회전을 명시한다.|
|입체 마스크|[Lens Studio Face Mesh](https://developers.snap.com/lens-studio/4.55.1/references/guides/lens-features/tracking/face/face-effects/face-mesh?lang=en)는 대상 얼굴, 메시와 재질을 사용한다.|정점 순서와 텍스처 좌표가 맞아야 한다. 추적할 수 없을 때는 가상의 얼굴에 붙이지 않고 숨긴다.|
|영상 이벤트|시간, 표정, 터치, 이전 프레임 상태가 결과를 바꾼다.|정지 사진 결과와 동작 규칙을 분리한다. 외부 코드를 실행하는 형식은 1차 범위에서 뺀다.|

[Adobe의 LUT 내보내기](https://helpx.adobe.com/photoshop/desktop/save-and-export/export-files-to-different-formats/export-color-lookup-tables.html)처럼 원본 제작 도구에서 색상표를 내보낼 수 있다면 다른 앱에서도 색을 공유할 길이 생긴다. 검토한 자료에서 메이투의 필터 ID나 TikTok 게시물 URL을 외부에서 그대로 실행할 수 있다는 근거는 찾지 못했다. ‘가져오기’에는 읽을 수 있는 파일 형식을 구체적으로 적고, 지원하지 않는 파일은 기존 편집을 보존한 채 거절한다.

## 4. 코스프레 행사에서 검증할 것

1. **분홍 조명과 흰 가발.** 볼의 붉은 기를 줄였더니 흰 머리가 회색으로 뜨는지 본다. 광택이 있는 의상의 가장 밝은 부분도 함께 비교한다.
2. **눈가의 별 스티커와 짙은 라인.** 피부를 부드럽게 한 뒤 라이너 끝과 장식이 지워지는지 원본을 번갈아 본다. 인식 실패 시 수동 선택 경로를 남긴다.
3. **전신과 소품.** 세로 줄무늬 벽 앞에서 검집, 계단, 재킷 끝이 휘는지 확인한다. 체형 보정은 사용자가 명시적으로 켜고, 같은 룩을 다른 사람에게 적용할 때는 빼 둔다.
4. **두 사람과 가림.** 얼굴이 교차할 때 효과가 다른 사람에게 옮겨가면 추적을 중지해야 한다. 대상 선택과 추적은 후속 실험이다.
5. **낮은 조도와 느린 통신.** 권한을 거절하거나 카메라를 쓸 수 없을 때 기기 사진 열기로 바로 이어지는지 시험한다.

## 5. 기술 결정에 주는 단서

브라우저에서 [카메라 스트림을 여는 API](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)는 보안 컨텍스트와 사용자 허가가 필요하다. 일반 HTTP로 공유하는 페이지에도 사진 선택 경로를 둔다. [MediaPipe 얼굴 기준점 안내](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web)는 후속 추적 실험의 출발점이다. 모바일에서 가발·렌즈·가림이 섞인 정확도와 발열은 따로 측정해야 한다.

첫 데모의 판단 기준은 ‘내 사진을 고르고, 원하는 색을 입히고, 한 번 되돌리고, 사본 한 장을 꺼낼 수 있는가’다. 이후에 제작자가 건넨 파일을 다른 기기에서 같은 색으로 열 수 있는지 확인한다.

## 실제로 내려받아 본 효과
<a id="external-effects"></a>

2026년 12월 30일에 확인한 기록이다. TikTok은 [공개 효과 정보](https://www.tiktok.com/api/effect/detail/?aid=1988&sticker_ids=2420270134,14519854,3390122645)의 `user_count` 값과 파일 크기를 대조했다. 인스타그램은 [제작자가 공개한 Spark AR 프로젝트와 통계](https://github.com/juanmv94/Spark-AR/tree/3064aaaa132278ad1faa043d64e885fbbbbc4336)의 열기 횟수를 사용했다. 서로 다른 지표이므로 두 플랫폼의 순위로 비교하지 않는다. 현재 한국 인기 순위도 이 숫자에서 추론할 수 없다.

|효과|기록한 수치|미라에서 확인한 부분|
|---|---|---|
|[BOY II](https://www.tiktok.com/effect/BOY-II-2420270134)|20,823,917|536,589바이트의 패키지에서 실제 장면이 가리키는 JPEG 색상표를 읽었다. 강도 30%, 밝기 −0.02.|
|[Makeup Lush](https://www.tiktok.com/effect/Makeup-Lush-3390122645)|9,127,257|색상표와 원래 강도 35%를 읽고, 같은 패키지의 갈색 렌즈를 뷰티에서 별도로 선택했다.|
|[shine by gorkem](https://www.tiktok.com/effect/shine-by-gorkem-5410435)|93,362,551|두 원본 재질이 참조하는 속눈썹과 입술 텍스처를 읽었다. 속눈썹 40%, 립 컬러 20%에서 시작한다. 원본 얼굴형 변형과 터치 애니메이션은 실행하지 않는다.|
|[Bold Glamour](https://www.tiktok.com/effect/Bold-Glamour-14519854)|306,841,677|97,574바이트 원본을 받았다. 외부 얼굴 모델과 스크립트에 의존하며 호환되는 색상표가 없다. 미라에서 적용되지 않는지 확인했다.|
|[ColorEyes](https://github.com/juanmv94/Spark-AR/tree/main/Instagram/ColorEyes)|135,091|고양이 눈, 하트 등 PNG 렌즈 8종을 읽고 눈꺼풀 안쪽에 그렸다.|
|[LUTcollection](https://github.com/juanmv94/Spark-AR/tree/main/Instagram/LUTcollection)|3,980|Candle Light, Foggy Night, Teal Orange, Vintage 표를 읽고 해당 셰이더의 파란색 단계 선택법을 확인했다.|
|[Noise](https://github.com/juanmv94/Spark-AR/tree/main/Instagram/Noise), Puzzle, EmotiveEyes, Sparkles, CuteMakeup|Noise 열기 16,084,593회|프로젝트 구조와 리소스를 확인했다. 기존 앱의 스크립트는 실행하지 않았다.|

[TikTok 주간 인기 제작자 페이지](https://effecthouse.tiktok.com/top-creators)에 노출된 효과도 따로 살펴봤다. 이 페이지는 제작자 순위를 집계한다. 개별 효과의 국내 순위는 알 수 없다. [두 원본 패키지](https://www.tiktok.com/api/effect/detail/?aid=1988&sticker_ids=2166378107,2513426802)를 실제로 읽어 보니 Don’t Blink Tung Sahur는 깜빡임 게임이고 Cap & Sunglasses for PET는 동물 얼굴에 3D 물체를 얹는다. 둘 다 지원하는 색상표와 렌즈가 없어 가져오기를 중단하는지 검사했다.

**색이 맞는지 확인한 방법.** 실제 패키지의 표 2개, Instagram 프로젝트의 표 4개, [TikTok Effect House 제작용 표](https://effecthouse.tiktok.com/learn/guides/workspace/assets/downloadable-assets/filter) 23개를 구분했다. 사진 네 장과 세 가지 강도를 조합한 348가지 화면에서 20,311,542개의 RGB 채널 값을 독립적인 표 조회 계산과 대조했다. 8비트 기준 최대 차이는 1이었다. 원본 앱 전체 렌더링과의 오차를 측정한 결과로 해석하면 안 된다.

**메이크업이 표정을 따라가는 방법.** [뷰티 필터 가이드](https://filmora.wondershare.com/trend-topic/best-tiktok-beauty-filter.html)에 소개된 [shine by gorkem](https://www.tiktok.com/api/effect/detail/?aid=1988&sticker_ids=5410435)의 605,215바이트 원본에는 색상표 대신 얼굴 메이크업 재질이 있다. 베이스와 투명도, 입 안을 가리는 마스크를 읽고 미라의 눈꺼풀과 입술 윤곽에 삼각형 단위로 입힌다. 위아래 입술을 나눠 치아가 드러나는 틈을 비운다. 눈을 감을 때는 속눈썹이 옅어지고 마스크 모드에서는 입술을 건드리지 않는다. 원작의 전용 모델이나 셰이더와 같은 결과를 보장하지 않는다.

**렌즈와 피부.** 렌즈 아홉 개를 눈이 보이는 사진 세 장과 등이 보이는 사진 한 장에 사용했다. 얼굴을 인식하지 못한 뒷모습에서는 픽셀 변화가 없었다. 눈꺼풀 테두리로 렌즈를 잘라낸 후 사진과 함께 메쉬를 변형한다. 피부는 얼굴 내부에서만 주변 밝기 분산으로 평활화 강도를 조절하고 눈·입술과 다른 인물을 보호한다. 별도의 TikTok 전용 신경망을 번들로 제공하지 않는다.

**파일 처리.** 미라는 원본 패키지의 명령을 실행하지 않는다. 웹 워커가 제한된 크기의 압축 프레임을 읽고 장면에서 참조한 자산을 찾는다. 장면이 모호하거나 지원하는 자산이 없으면 적용하지 않는다. 원본 패키지와 테스트용 실제 사진은 공개 저장소나 앱에 넣지 않았다. [직접 열어 보는 방법](format.html#s0)
