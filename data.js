/*
  〈벙커 제로: 추방자들〉 사이트 데이터
  공연 정보, 용의자, 투표 초깃값, 관람 안내는 이 파일만 고치면 사이트 전체에 반영됩니다.
  값이 null 이면 사이트에 "추후 공개"로 표시됩니다.
*/
window.SHOW = {
  title: "벙커 제로: 추방자들",
  genre: "아포칼립스 미스터리 관객 참여형 이머시브 연극",
  message: "우리는 진실을 찾고 있는가, 아니면 추방할 사람을 찾고 있는가?",
  siteUrl: "snowater121.github.io/bunker-zero", // 도메인이 정해지면 입력 (예: "bunkerzero.kr"). 비워 두면 현재 주소를 씁니다.

  // 산소 표시기: 페이지 맨 위에서 start, 맨 아래에서 end
  oxygen: { start: 19.3, end: 17.6 },

  // 심장 박동(bpm): 처음 열 때 rest 에서 start 까지 오르고, 페이지 맨 아래에서 end
  heart: { rest: 72, start: 96, end: 124 },

  // 공연 정보. 미확정 항목은 null
  info: {
    period: null,          // 예: "2026.12.04 ~ 12.27"
    times: null,           // 예: "평일 19:30 / 주말 14:00, 18:30"
    venue: "부천아트벙커B39 소각동 전체",
    address: "경기도 부천시 삼작로 53", // 확인 필요
    mapUrl: "https://map.naver.com/p/search/부천아트벙커B39",
    runtime: "150분 (사전 안내, 퇴장 포함), 인터미션 없음",
    format: "무좌석 공간 순환 탐색형, 회차당 100명 (25명씩 4그룹)",
    cast: "배우 12명",
    rating: null,
    access: "자막, 수어통역 회차 운영. 연무 없는 우회 입장 가능"
  },

  // 티켓. 가격, 할인, 예매처가 확정되면 채웁니다.
  ticket: {
    prices: null,   // 예: [{ name: "일반", price: "110,000원" }]
    discounts: null,
    vendors: null   // 예: ["NOL 티켓", "YES24 티켓"]
  },

  // 용의자 4인과 각자의 탐색 공간.
  // spots 는 방 이미지에서 누를 수 있는 조사 지점입니다. x, y 는 이미지 왼쪽 위 기준 위치(%)입니다.
  // type: "sealed" 봉인된 증거물(내용을 밝히지 않음), "rumor" 주민 소문(미확인 정보 라벨), "note" 분위기용 관찰.
  // 공연장에서 찾아야 할 핵심 단서의 내용은 사이트에 적지 않습니다. sealed 지점에는 위치 이름만 둡니다.
  // 지점은 방마다 몇 개든 추가할 수 있고, image 에 클로즈업 이미지 경로를 넣으면 함께 보여 줍니다.
  // 모든 문구는 임시이며 창작 파트 검수가 필요합니다.
  suspects: [
    {
      id: "lee",
      name: "이지원",
      job: "의사",
      room: "긴급 의료실",
      photo: "images/suspect-1.jpg",
      roomPhoto: "images/room-1.jpg",
      suspicion: "벙커에 병을 들여온 사람으로 지목됐다.",
      spots: [
        { x: 27, y: 38, type: "sealed", label: "약품 캐비닛", text: "관제실이 봉인한 증거물입니다. 내용은 벙커 안에서 공개됩니다.", image: "images/sealed-lee.jpg" },
        { x: 69, y: 60, type: "rumor", label: "안쪽 침대", text: "밤마다 약품 상자를 들고 나가는 걸 봤다는 사람이 있다.", image: "images/clue-lee-2.jpg" },
        { x: 21, y: 78, type: "note", label: "처치 카트", text: "접힌 붕대와 빈 쟁반. 누군가 방금까지 쓰던 자리다.", image: "images/clue-lee-3.jpg" }
      ],
      votes: 312
    },
    {
      id: "baek",
      name: "백도현",
      job: "전직 물류기업 대표",
      room: "생존 자원 배급창고",
      photo: "images/suspect-2.jpg",
      roomPhoto: "images/room-2.jpg",
      suspicion: "식량을 구해 오겠다던 약속을 아직 지키지 않았다.",
      spots: [
        { x: 8, y: 80, type: "sealed", label: "계산대 위 철제 상자", text: "관제실이 봉인한 증거물입니다. 내용은 벙커 안에서 공개됩니다.", image: "images/sealed-baek.jpg" },
        { x: 59, y: 61, type: "rumor", label: "쌓인 자루", text: "식량을 따로 챙겨 두고 있다는 말이 돈다.", image: "images/clue-baek-2.jpg" },
        { x: 17, y: 35, type: "note", label: "통조림 선반", text: "통조림이 몇 개 남지 않았다. 선반 대부분이 비어 있다.", image: "images/clue-baek-3.jpg" }
      ],
      votes: 287
    },
    {
      id: "kang",
      name: "강태식",
      job: "산소 설비 기술자",
      room: "산소 공급실",
      photo: "images/suspect-3.jpg",
      roomPhoto: "images/room-3.jpg",
      suspicion: "산소 코어에 가장 가까이 있던 사람이다.",
      spots: [
        { x: 67, y: 72, type: "sealed", label: "밸브 아래 바닥", text: "관제실이 봉인한 증거물입니다. 내용은 벙커 안에서 공개됩니다.", image: "images/sealed-kang.jpg" },
        { x: 21, y: 58, type: "rumor", label: "점검 계단", text: "사고 전날 밤 공급실에 혼자 있었다고들 한다.", image: "images/clue-kang-2.jpg" },
        { x: 66, y: 38, type: "note", label: "계기판", text: "바늘이 모두 낮은 쪽을 가리키고 있다.", image: "images/clue-kang-3.jpg" }
      ],
      votes: 341
    },
    {
      id: "min",
      name: "민지후",
      job: "청년 생존자",
      room: "임시 거주구역",
      photo: "images/suspect-4.jpg",
      roomPhoto: "images/room-4.jpg",
      suspicion: "벙커에 아무 보탬이 되지 않는다는 말을 듣는다.",
      spots: [
        { x: 39, y: 76, type: "sealed", label: "소지품 꾸러미", text: "관제실이 봉인한 증거물입니다. 내용은 벙커 안에서 공개됩니다.", image: "images/sealed-min.jpg" },
        { x: 17, y: 80, type: "rumor", label: "양철 컵", text: "배급 줄에 서지도 않는데 굶는 걸 본 사람이 없다고 한다.", image: "images/clue-min-2.jpg" },
        { x: 30, y: 58, type: "note", label: "개어 놓은 옷", text: "옷 몇 벌과 담요가 전부다. 짐이 많지 않다.", image: "images/clue-min-3.jpg" }
      ],
      votes: 264
    }
  ],

  // 관람 안내, FAQ
  faq: [
    {
      q: "어떤 옷과 신발이 좋나요?",
      a: "150분 동안 좌석 없이 걷고 서서 관람합니다. 편한 신발과 움직이기 쉬운 옷을 권합니다."
    },
    {
      q: "150분 내내 이동하나요?",
      a: "25명씩 네 그룹으로 나뉘어 네 개 공간을 차례로 돌고, 중간 집결과 최종 투표 때 한곳에 모입니다. 인터미션은 없습니다."
    },
    {
      q: "연무가 걱정됩니다.",
      a: "입장 구간인 방역 게이트에서 연무를 사용합니다. 연무를 피해야 하는 관객은 연무 없는 우회 입장로를 이용할 수 있으니 현장 안내원에게 말씀해 주세요."
    },
    {
      q: "자막과 수어통역이 있나요?",
      a: "자막과 수어통역을 제공하는 회차를 운영합니다. 해당 회차는 공연 일정과 함께 공개합니다."
    },
    {
      q: "늦게 도착하면 입장할 수 있나요?",
      a: "그룹 단위로 함께 이동하는 공연이라 시작 후에는 입장이 제한될 수 있습니다. 세부 기준은 예매 오픈 때 안내합니다."
    },
    {
      q: "결말을 이야기해도 되나요?",
      a: "결말은 하나가 아니며 회차마다 관객의 투표로 정해집니다. 다음 관객을 위해 결말을 공개하지 않겠다는 서약에 함께해 주세요."
    },
    {
      q: "짐은 어디에 두나요?",
      a: "이동하며 관람하므로 큰 짐은 입장 전에 맡겨야 합니다. 보관 방법은 예매 오픈 때 안내합니다."
    },
    {
      q: "촬영해도 되나요?",
      a: "공연 중 사진, 영상 촬영과 녹음은 할 수 없습니다."
    }
  ]
};
