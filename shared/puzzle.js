// サーバーの採点と、画面の表示で同じ物を使う計算
export const pressure = (ms) => 100 * Math.pow(Math.max(0, ms) / 8000, 1.3); // 圧力弁の目盛り(8秒で100)
