# 사진 속 관절과 옷선을 따라 움직이는 메쉬

어깨를 기울이고 한쪽 무릎을 굽힌 사진을 떠올려 보자. 허리를 줄이면 양옆의 옷선은 따라와야 한다. 옆으로 늘어뜨린 팔과 등 뒤의 문틀, 친구의 재킷은 그대로 있어야 한다. 미라가 0.7에서 풀려는 문제다.

[메쉬를 켠 편집기](index.html?try=mesh&lang=ko) · [같은 도형으로 비교하기](#s0)

## 소매와 단추가 얼마나 움직일까

<!-- PLAYGROUND -->

**주황색은 팔, 흰 점은 단추다.** 폭을 바꾸고 오른쪽 단추의 고정점을 껐다 켜 보자. 아래 숫자는 각 영역에서 원본과 RGB가 다른 픽셀 수다. 녹색 표시선은 세지 않는다. 0으로 돌리면 두 결과가 원본과 같아진다.

양쪽 모두 같은 480 × 640 격자와 기준점, 같은 슬라이더 값을 쓴다. 왼쪽은 0.6의 타원 변형, 오른쪽은 0.7의 실제 메쉬 코드를 실행한다. 같은 숫자가 두 방법에서 같은 허리 둘레를 뜻하지는 않는다. 두 방식의 차이를 보려고 이 그림에서는 배경 분리를 껐다.

**폭 −45에서의 결과**를 보면 왼쪽 소매에서 1,085픽셀이 달라졌다. 오른쪽 메쉬의 첫 구현도 429픽셀을 움직였다. 삼각형 사이에 낀 팔을 놓쳐 출력 픽셀에서도 팔꿈치와 손목 사이를 보호하도록 고쳤다. 수정 뒤 이 도형의 소매에서 달라진 픽셀은 0개다. 단추는 고정 전 223개, 고정 후 0개다. 실제 사진에서는 추정한 관절 위치와 옷의 넓이가 달라질 수 있다.

## 미라에서 써보기

<!-- MESHSHOTS -->

1. [허리 보정 예제](index.html?try=mesh&lang=ko)를 열고 **폭**을 움직인다. 오른쪽 그물 아이콘으로 망의 안쪽 선을 켜거나 끈다. 허벅지를 고르면 두 다리에 서로 다른 망이 생긴다.
2. 사진 왼쪽 아래 **고정점**을 누르고 벨트 버클이나 소품 위를 톡 누른다. 최대 8곳까지 고정할 수 있다. 다시 누르면 그 점만 풀리고 ×를 누르면 모두 풀린다.
3. **완료**를 누르고 **비교**를 길게 눌러 확인한다. 고정점은 얼굴·체형 도구의 변형만 막는다. 색과 장식은 그대로 적용된다. 고정점과 안내선은 파일에 그려지지 않는다.
4. 고정점은 그 사진의 작업 기록에만 남는다. 촬영 중에는 사람이 화면 안에서 움직이므로 수동 고정점을 제공하지 않는다. 프리셋에 들어갈 수 있는 수동 보정 중심과도 별개다.

## 직접 움직여 본 편집 도구

[Photopea의 Puppet Warp](https://blog.photopea.com/photopea-4-7-puppet-warp.html)를 브라우저에서 직접 시험했다. 1,280 × 720 흰 문서에 교차하는 선을 그린 뒤 기본 모드, 중간 밀도, 확장 2 px에서 가운데 핀 하나를 왼쪽으로 화면상 46픽셀 당겼다. 이 수치는 브라우저에서 끈 거리다.

- 교차점 네 곳만 잡아 두니 먼 쪽 문서 가장자리까지 안으로 끌려 들어왔다.
- 변형을 취소하고 같은 네 곳에 더해 문서 모서리 근처 네 곳도 고정했다. 같은 거리를 당겼을 때 외곽 이동은 줄었다. 이동한 핀 가까이에는 여전히 뾰족하게 꺾이는 부분이 보였다.
- 이동량을 줄이고 망 표시를 끄니 선의 실제 굴곡을 비교하기 쉬웠다. 이 실험에서 얻은 설계 기준은 고정점과 접힘 방지를 따로 두는 것이다.

직접 조작한 것은 Photopea의 도형이다. 아래 제품은 제작사가 공개한 자료에서 확인한 동작이다.

## 앱마다 공개한 내용이 다르다

|도구|공개 자료에서 확인한 내용|미라에 적용할 판단|
|---|---|---|
|[메이투 MT Lab](https://www.meitu.com/en/media/305)|어깨, 팔꿈치, 엉덩관절, 무릎 등 골격 기준점과 몸의 윤곽점을 실시간으로 찾는다고 설명한다.|관절로 방향을 정하고 양옆 폭은 사진에서 따로 잰다.|
|[YouCam Perfect](https://www.perfectcorp.com/consumer/blog/photo-editing/best-waist-shaper/)|허리를 자동으로 찾은 다음 슬라이더를 움직인다. 배경을 보호하는 단계와 복잡한 장면의 오류도 안내한다.|허리 뒤 창틀, 허리에 붙은 손, 다른 사람의 팔을 별개 문제로 시험한다.|
|[BeautyPlus](https://www.beautyplus.com/features/body-editor)|다리, 허리, 팔, 골반을 각각 조절할 수 있다.|왼쪽과 오른쪽의 기울기가 달라도 한 슬라이더로 조절한다.|
|[TikTok Effect House](https://effecthouse.tiktok.com/learn/guides/workspace/objects/face-effects/face-stretch)|얼굴의 2D 기준점을 움직여 변형을 설계한다. [Face Liquify](https://effecthouse.tiktok.com/learn/guides/workspace/objects/face-effects/face-liquify)는 별도의 도구다.|일상 사용자는 슬라이더만 쓰고, 자세히 보고 싶을 때 기준선을 켠다.|
|[Volcengine 효과 SDK](https://docs.volcengine.com/docs/intelligent-beautification-effects/product-features?lang=zh)|신체 기준점으로 허리, 팔, 다리 등 부위별 조정을 지원한다. [Effect House 2D Keypoint Tracker](https://effecthouse.tiktok.com/learn/guides/workspace/objects/ar-tracking/2d-keypoint-tracker)는 관절 18개를 추적한다.|제작 도구의 추적 좌표와 최종 화면을 그리는 변형 단계를 구분한다.|
|[Photoshop Puppet Warp](https://helpx.adobe.com/uk/photoshop/desktop/effects-filters/artistic-stylize-filters/distort-specific-image-areas-with-puppet-warp.html)|메쉬에 핀을 놓아 움직일 영역을 제어한다. [Liquify의 고정 마스크](https://helpx.adobe.com/photoshop/desktop/effects-filters/artistic-stylize-filters/freeze-or-thaw-areas.html)는 변형에서 제외할 곳을 정한다.|움직이는 옷선과 고정할 관절, 배경의 보호 범위를 구분한다.|

앱별 설명과 개발자 문서는 위 기능의 근거다. 이 자료로 각 앱의 내부 변형식이나 특정 논문 채택 여부까지 알 수는 없다. 특히 Effect House의 얼굴 도구를 틱톡 영상 전체의 체형 보정 방식으로 일반화할 수 없다.

## 어떤 방법을 고를까

- **타원형 변형**은 미라 0.6이 쓰던 방법이다. 중심점부터 거리가 멀어질수록 힘을 줄인다. 자동으로 잡은 타원도 윤곽의 좌우 차이, 가까운 다른 관절을 따로 표현하기는 어렵다. 작은 수동 보정에 유용하다.
- **[이동 최소제곱법](https://people.engr.tamu.edu/schaefer/research/mls.pdf)**은 주변 제어점에 거리별 가중치를 줘 각 위치의 변환을 구한다. 손으로 여러 곳을 잡아당기는 편집에 어울린다. 제어점이 늘어날수록 계산이 많아지므로 격자에서 계산한 값을 보간하는 선택지도 있다.
- **[ARAP](https://graphics.stanford.edu/courses/cs468-07-winter/Papers/imh-rpsm-05.pdf)**은 삼각형이 원래 모양을 가급적 유지하도록 정점의 위치를 푼다. 소품의 형태 보존에 매력적이다. 폭을 의도적으로 바꿀 곳과 단단하게 유지할 곳의 제약을 구분해야 한다.
- **[MovieReshape](https://www.mpi-inf.mpg.de/~theobalt/MovieReshape.pdf)**는 영상의 인체 모형을 추적하고 형태 변화를 프레임에 투영한다. 회전하는 몸과 장면 전체의 일관성을 다루는 연구다. 느슨한 망토와 가려진 팔다리를 단일 셀카로 추정하는 문제는 여전히 남는다.
- **[구조를 활용한 변위 예측](https://openaccess.thecvf.com/content/CVPR2022/papers/Ren_Structure-Aware_Flow_Generation_for_Human_Body_Reshaping_CVPR_2022_paper.pdf)**은 골격과 부위 사이 연결 정보를 이용해 어느 픽셀을 어디로 옮길지 학습한다. 미라에 도입하려면 모델 배포 권리와 휴대폰 지연 시간, 편집 강도 제어부터 검증해야 한다.
- **이번 선택은 2D 삼각형 메쉬다.** 이미 기기에서 구한 점과 마스크를 이용할 수 있고, 움직인 정점과 고정한 정점을 직접 보여 줄 수 있다. 위 논문들의 학습 가중치나 코드를 가져오지 않았다.

## 미라가 사진 한 장을 처리하는 순서

[자세 모델](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker)은 몸의 33개 기준점을, [얼굴 모델](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker)은 얼굴의 478개 점을 추정한다. 미라는 편집할 부위에 필요한 일부 점만 작업 스레드에서 받는다. 사진에는 자세 Full 모델을, 실시간 카메라에는 Lite 모델을 쓴다.

**망을 놓는다.** 몸통은 어깨 중심과 골반 중심을, 팔다리는 양 끝 관절을 잇는다. 배경 보호가 켜진 상태에서 인물 마스크를 얻으면 몸의 축에서 양쪽으로 나아가면서 윤곽 경계를 읽는다. 경계가 모호하거나 화면 끝을 만나면 관절로 추정한 기본 폭을 쓴다. 얼굴은 얼굴 외곽점들의 가로 단면을 이용하고 마스크 보조에서는 눈 사이 거리로 추정한다.

**망을 움직인다.** 한 부위의 15 × 17개 정점이 삼각형 448개를 만든다. 바깥 고리를 고정하고 중앙에서 양옆으로 힘을 나눈다. 눈금에 따라 삼각형의 방향이 뒤집히거나 넓이가 원래의 20% 미만으로 줄어들 것 같으면 부위 전체에 적용할 강도를 낮춘다. 변형된 삼각형 안의 점이 원본의 어디에 해당하는지 세 꼭짓점의 비율로 계산해 색을 읽는다. 화면에는 보기 편하게 선 일부만 표시한다.

**실패할 때의 동작도 정한다.** 기준점을 잡지 못하면 사진에서 사용자가 위치를 지정할 수 있다. 직접 위치를 정한 부위와 자유 조절은 타원 브러시를 쓴다. 망토와 팔이 붙거나 두 사람이 서로 가리면 인물 전체 마스크로는 어느 쪽 윤곽인지 알기 어렵다. 배경을 복원하거나 가려진 신체 모양을 생성하지 않는다.

## 검증한 범위

어깨, 가슴, 허리, 골반, 양팔, 양쪽 허벅지와 종아리의 10개 망에 폭과 길이의 양 끝값, 범위 35·100·200을 조합했다. 이 테스트에서 삼각형 53,760개의 방향과 최소 면적을 검사했다. 별도로 팔 겹침, 기울어진 다리, 비대칭 윤곽, 다른 사람 보호, 고정 영역의 픽셀, 되돌리기와 내보내기도 검사한다. 합성 도형에서 통과한 범위를 실제 촬영 환경의 정확도로 해석할 수는 없다.

[메쉬 계산](https://github.com/oRE-o/mira-camera/blob/main/docs/mesh.js) · [고정점 계산](https://github.com/oRE-o/mira-camera/blob/main/docs/anchors.js) · [자동 검사](https://github.com/oRE-o/mira-camera/blob/main/tests/mesh.test.js)
