INSERT OR IGNORE INTO users (username, password_hash) VALUES ('dev', '00000000000000000000000000000000:053759aefc68ef45593ea65227e7e4f6a43086aae217e4bd2ad60c528dfe6dc5');
INSERT OR IGNORE INTO users (username, password_hash) VALUES ('dev-empty', '01010101010101010101010101010101:febb4e237d57b75a7604e3c1da84adf2ae76b0193a2a49204ae44ce988806e7b');
INSERT INTO videos (user_id, youtube_id, title, channel_name, channel_id, duration, language1, language2, vss_id1, vss_id2, edited_at)
VALUES ((SELECT id FROM users WHERE username = 'dev'), '7GU_VQfgMT0', 'Billlie | ''cloud palace'' 𝐁efore sunrise live', 'Billlie', 'UCyc9sUCxELTDK9vELO5Fzeg', 210, 'ko', 'en', '.ko', '.en', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

INSERT INTO captions (video_id, idx, begin, end, text1, text2) VALUES
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 0, 25.585, 29.489, '꼬집어 봐 뜬 꿈인 것 같아', 'am I awake? or am I still dreaming'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 1, 29.489, 35.66, '밤새 몇 번의 get back to bed yeah', 'I pinch myself and get back to bed'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 2, 35.66, 38.198, '널 향한 short cut', 'I need a short cut'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 3, 38.198, 39.954, '찾아보려 애써', 'that leads to the answer'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 4, 39.954, 44.884, '아직 좀 헷갈리기는 해', 'I still don''t know which way I should choose'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 5, 44.884, 47.602, '매번 헤매던 그림을', 'solving the puzzle back to you'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 6, 47.602, 49.986, '다시 걸어가고 있어', 'and I''m walking through it again'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 7, 49.986, 52.469, '작은 틈이 생겼다며', 'there''s a gap that I didn''t check'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 8, 52.469, 58.421, '다 끝났다 생각한 순간 차올라 yeah', 'when I thought this is the end I found a new way yeah'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 9, 58.421, 60.264, '제자리 같은 공간', 'feeling stuck and getting numb'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 10, 60.264, 63.83, '오히려 더 달리고 싶어 난', 'wanna run away and breathe in fresh air'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 11, 63.83, 67.29, 'can''t stop it''s my world', 'can''t stop it''s my world'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 12, 67.29, 70.042, '이미 모든 건 정해져 있어', 'I toss a coin the fate is in my hand'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 13, 70.042, 72.585, '수많은 미로 안갯속', 'somebody tell me where I am'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 14, 72.585, 75.597, '그 많은 어떤 길도', 'running in a foggy maze'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 15, 75.597, 78.192, '나를 속이고 숨겨 흐르는 초침', 'think I''m fooled by the time but I''m not gonna stop'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 16, 78.192, 80.511, '멈춘다 해도 갈래', 'nothing can make me slow down'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 17, 80.511, 82.735, '다시 길을 잃어도', 'even if I lose my path'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 18, 82.735, 87.946, '이렇게 해서라도 난 너를 만나고 싶어', 'if I could see you again'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 19, 87.946, 91.062, 'lucid한 기분 느껴 보려 해', 'lucid like a dream I wanna feel it'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 20, 92.601, 94.588, '풀리지 않는 mystery', 'it''s a bit of a mystery'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 21, 94.588, 97.111, '애매한 퀴즈를 푸는 일', 'solving a riddle but I''m clueless'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 22, 97.111, 103.714, '저 멀리 보인 건 난 걸 비현실적인 REM 속 walkway', 'lost in this made-up REM sleep walkway'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 23, 103.714, 106.133, '알다가도 여긴 또 어디', 'I thought I knew but I don''t know here'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 24, 106.133, 113.711, '더 이상하게 펼쳐진 viewfinder 뒤', 'more unfamiliar in this strange viewfinder screen'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 25, 113.711, 116.14, '방향은 다 정해져 있어', 'any road I take you''ll be waiting'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 26, 116.14, 118.519, '끊어진 미로 안갯속', 'I gotta find out where I am'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 27, 118.519, 121.595, '지워진 어떤 길도', 'running in a foggy maze'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 28, 121.595, 126.469, '나를 속이고 숨겨 흐르는 초침 멈춘다 해도 갈래', 'nothing can make me slow down'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 29, 126.469, 128.748, '다시 길을 잃어도', 'even if I lose my path'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 30, 128.748, 133.824, '이렇게 해서라도 난 너를 만나고 싶어', 'if I could see you again sure I can take another step'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 31, 133.824, 137.14, 'lucid 한 기분 느껴 보려 해', 'lucid like a dream I wanna feel it'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 32, 138.481, 143.42, '구름 그 위로 몸이 떠올라', 'my body goes up reaching the skyline'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 33, 143.42, 149.028, '이 순간 자유로운 난 moonlight', 'higher than clouds shining down like moonlight'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 34, 149.028, 153.251, '어떤 길도 상관없어', 'which way who cares doesn''t matter'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 35, 153.251, 154.713, '(어떤 palace)', '(any palace)'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 36, 154.713, 159.504, '뚫고서 네게 날아가', 'cuz I can just fly straight to you'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 37, 159.504, 162, '뒤돌아섰던 태양도', 'I left behind the burning sun'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 38, 162, 164.937, '향해왔던 저 달도', 'reaching for the moon and stars'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 39, 164.937, 167.416, '나를 속이고 숨겨 흐르는 초침', 'think I''m fooled by the time but I''m not gonna stop'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 40, 167.416, 169.695, '멈춰두고서 갈래', 'nothing can bring me back down'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 41, 169.695, 172.213, '다시 길을 잃어도', 'even if I lose my path'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 42, 172.213, 177.16, '이렇게 해서라도 난 너를 만나고 싶어', 'if I could see you again sure I can take another step'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 43, 177.16, 178.522, 'lucid한 기분', 'lucid like a dream'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 44, 178.522, 179.96, 'lucid한 moment', 'lucid like moment'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 45, 179.96, 182.498, '녹아내린 어제도', 'turn away from yesterday'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 46, 182.498, 185.315, '닿지 않는 내일도', 'let tomorrow take my hand'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 47, 185.315, 188, '나를 속이고 숨겨 안갯속 규칙', 'fool me once fool me twice gonna find out the rules'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 48, 188, 190.02, '갇힌다 해도 갈래', 'I won''t be locked in again'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 49, 190.02, 192.578, '다시 길을 잃어도', 'even if I lose my path'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 50, 192.578, 197.794, '이렇게 해서라도 난 너를 만나고 싶어', 'if I could see you again sure I can take another step'),
((SELECT id FROM videos WHERE youtube_id = '7GU_VQfgMT0'), 51, 197.794, 201.797, '날 부른 이름 듣고 있으니까', 'I''m hearing my name you left in the wind');

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '꼬집어', 0, 0, 'to pinch (꼬집다)', '꼬집어 봐 뜬 꿈인 것 같아', 25.585, '掐', '꼬집어 보다 = pinch oneself to check if dreaming'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 0
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '헷갈리기는', 0, 5, 'to be confused (헷갈리다)', '아직 좀 헷갈리기는 해', 39.954, '', '-기는 하다 pattern = does (verb) but...'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 4
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '헤매던', 0, 3, 'to wander lost (헤매다)', '매번 헤매던 그림을', 44.884, '', ''
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 5
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '차올라', 0, 13, 'to well up, to rise (차오르다)', '다 끝났다 생각한 순간 차올라 yeah', 52.469, '', '차오르다 = to fill up, surge, well up'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 8
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '제자리', 0, 0, 'same place, standing still', '제자리 같은 공간', 58.421, '', '제자리걸음 = marking time, going nowhere'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 9
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '미로', 0, 4, 'maze, labyrinth', '수많은 미로 안갯속', 70.042, '迷路', ''
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 13
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '안갯속', 0, 7, 'in the fog, shrouded in mist', '수많은 미로 안갯속', 70.042, '', '안개 (fog) + 속 (inside)'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 13
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '초침', 0, 14, 'second hand (of a clock)', '나를 속이고 숨겨 흐르는 초침', 75.597, '秒針', '흐르는 초침 = flowing/ticking second hand'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 15
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '비현실적인', 0, 14, 'unrealistic, surreal', '저 멀리 보인 건 난 걸 비현실적인 REM 속 walkway', 97.111, '非現實的; 비(non) + 현실(reality) + 적(adjective suffix)', ''
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 22
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '애써', 0, 5, 'to try hard, make an effort (애쓰다)', '찾아보려 애써', 38.198, '', ''
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 3
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '뚫고서', 0, 0, 'breaking through (뚫다)', '뚫고서 네게 날아가', 154.713, '', '-고서 = after doing; 뚫다 = to pierce/break through'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 36
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '녹아내린', 0, 0, 'melted away (녹아내리다)', '녹아내린 어제도', 179.96, '', '녹다 (melt) + 내리다 (go down) compound verb'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 45
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '닿지', 0, 0, 'to reach, touch (닿다)', '닿지 않는 내일도', 182.498, '', '닿지 않는 = unreachable'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 46
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '갇힌다', 0, 0, 'to be trapped, locked in (갇히다)', '갇힌다 해도 갈래', 188, '', '갇히다 = passive of 가두다 (to confine)'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 48
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '펼쳐진', 0, 7, 'unfolded, spread out (펼쳐지다)', '더 이상하게 펼쳐진 viewfinder 뒤', 106.133, '', '펼치다 (spread) + 지다 (passive)'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 24
  WHERE v.youtube_id = '7GU_VQfgMT0';

INSERT INTO videos (user_id, youtube_id, title, channel_name, channel_id, duration, language1, language2, vss_id1, vss_id2, edited_at)
VALUES ((SELECT id FROM users WHERE username = 'dev'), 'DtK-CkwNHSY', 'SecretBase 260211 ParkShiOn.SSS [ EN JP CN ]', 'tripleS official', 'UCJnL-TBcsYrF2SLs7tmiC8Q', 272, 'ko', 'en', 'a.ko', '.en-US', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

INSERT INTO captions (video_id, idx, begin, end, text1, text2) VALUES
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 0, 0.873, 2.999, '안녕하세요, 시온입니다.', 'Hi, it''s Shion.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 1, 3.269, 7.975, '오늘은 2월 11일 수요일이고요.', 'Today is Wednesday, February 11th.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 2, 8.519, 14.581, '저는 지금 영통 팬사를 끝나고 이렇게 영상 일기를 찍고 있습니다.', 'I just finished a video fan sign and now I''m filming this video diary.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 3, 15.28, 20.954, '오랜만에 이렇게 영상 일기로 찾아뵙는 거 같은데요. 여러분들 보고 싶으셨죠?', 'It feels like it''s been a while since I did a video diary. You all missed me, right?'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 4, 21.96, 23.869, '그렇다고 하세요!', 'Tell me you missed me!'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 5, 25.41, 31.893, '약간 이제 컴백 이후로 영상 일기가 처음인 거 같은데요.', 'I think this is my first video diary since our comeback.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 6, 33.399, 36.498, '최근에 또 할 얘기가 엄청 많아요.', 'There''s so much I''ve been wanting to tell you lately.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 7, 36.69, 42.443, '최근에 제가 또 대전에 시그널 찍으러 빵 투어를 갔잖아요.', 'Recently, we went to Daejeon to film the bread tour episode of SIGNAL.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 8, 42.943, 48.419, '뭔가 시그널 찍으러 근처로는 많이 갔는데', 'We often travel nearby for SIGNAL shoots,'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 9, 48.421, 53.354, '대전까지 간 적은 진짜 처음이라서 되게 놀랐고', 'but it was my first time going all the way to Daejeon, and I was really surprised.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 10, 53.773, 57.205, '처음에 이제 스케줄표에 대전 빵 투어 이렇게 있어서', 'When I saw "Daejeon Bread Tour" on the schedule,'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 11, 57.208, 69.792, '멤버들도 그렇고 저도 그렇고 약간 대전 지점, 약간 대전 가게의 서울 지점 이런 빵집 투어인 줄 알았는데', 'the members and I thought it meant visiting Seoul branches of bakeries originally from Daejeon.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 12, 70.027, 77.822, '진짜 성심당도 가고 근처에 맛집도 가고 이렇게 해서 되게 놀랐던 시그널 촬영이었고요.', 'But we actually got to visit Seongsimdang and other famous local spots nearby.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 13, 79.119, 86.397, '되게 신유 언니도 그렇고 하연이도 그렇고 되게 뿌듯해하고 즐거워했던 촬영이었던 거 같습니다.', 'I think Xinyu unnie and HaYeon were really satisfied and had a lot of fun too.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 14, 87.476, 93.612, '뭔가 오랜만에 대전을 촬영으로 가게 돼서 반갑기도 했고', 'It made me so happy to visit Daejeon for filming after such a long time.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 15, 94.089, 105, '그 거리에서 진짜 지나가는데 저희 타이틀곡도 아닌데 진짜 불꽃놀이가 들린 거예요.', 'While we were walking around the city, "Firework Diary" started playing, even though it''s not the title track.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 16, 105.085, 113.313, '진짜 그 편의점 앞에서 갑자기 진짜 불꽃놀이 인트로가 바로 들렸어요.', 'Out of nowhere, I heard the intro of "Firework Diary" in front of a convenience store.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 17, 113.316, 121.047, '그래서 이거 뭐지? 진짜 너무 당황스러웠는데 뭔가 감사했던 일이었어요.', 'I was like, "Wait, what?" and totally shocked, but also so grateful.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 18, 121.05, 125.792, '진짜 이거는 운명인 거 같아요. 진짜 대박!', 'I honestly felt like it was fate. It was the best!'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 19, 126.692, 135, '그리고 또 빵 라이브 했던 것도 되게 의미 있었던 거 같고', 'Also, the bread-themed live stream we did before was such a meaningful time.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 20, 135.625, 141.308, '요즘 뭔가 되게 빵 관련해서 많이 찍어서 되게 신기했던 거 같아요.', 'Lately, we''ve been filming a lot of bread-related content, and it feels kind of surreal.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 21, 141.612, 150.217, '뭔가 갑자기 제가 내가 박시온인지 빵시온인지 약간 헷갈리는 그런 느낌이었고요.', 'I almost couldn''t tell if I was Park ShiOn or "Bread ShiOn."'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 22, 150.383, 154.578, '또 요즘에 저희 콘서트 준비도 열심히 하고 있는데요.', 'And recently, we''ve been working really hard preparing for the concert.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 23, 154.967, 162.859, '멤버들도 말했다시피 진짜 콘서트 셋리가 예전이랑 좀 많이 다를 거고', 'Like the members mentioned, this concert''s setlist is a bit different from before.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 24, 162.862, 169.091, '또 그것만큼 저희가 알차게 준비를 하고 있으니까 다들 많이 기대해 주시고', 'We''re putting together something even more special, so please look forward to it.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 25, 169.229, 179.212, '또 기대 많이 해 주시는 것 같은데 그만큼 저희가 웨이브 분들이 만족할 수 있게끔 열심히 준비를 해 보도록 하겠습니다.', 'I know WAV is really excited, and we''ll work hard to live up to your expectations.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 26, 182.296, 191.152, '또 오가는 길도 안전하게 저희 모두 다 다녀올 테니까요.', 'We''ll make sure to travel safely to and from the venue,'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 27, 191.374, 195.642, '웨이브 분들도 항상 조심하시고', 'so WAV, please stay safe too.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 28, 195.642, 202.35, '요즘 날씨도 되게 추운데 감기도 독감도 모두 조심하세요. 아시겠죠?', 'It''s been really cold lately, so be careful not to catch a cold or the flu, okay?'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 29, 203.864, 215.36, '그리고 또 오랜만에 문 유닛이랑 같이 연습을 하니까 또 되게 새롭더라고요. 재밌기도 하고', 'Also, we''ve been practicing as the moon unit again, and it feels really fresh and fun.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 30, 215.478, 220.759, '저희 문 유닛이 되게 어이가 없게 웃긴 멤버들이 다 모여 있거든요.', 'The moon unit has such uniquely funny members in the most unexpected ways.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 31, 221.079, 228.006, '그래서 진짜 이 케미를 웨이브 여러분들께 진짜 보여 드리고 싶은데 되게 아쉬운 거 같아요.', 'So it''s a bit of a shame that we can''t show that chemistry to WAV yet.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 32, 228.009, 230.541, '진짜 웨이브 분들도 아시긴 하겠지만', 'I''m sure you already know,'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 33, 230.543, 236.11, '진짜 그 연습실에서 웨이브도 같이 있었으면 좋겠다는 그런 마음이 큰 거 같습니다.', 'but there are so many times in the practice room when I think, "I wish WAV could be here with us."'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 34, 237.434, 241.057, '뭔가 콘서트 준비를 하고 있는데', 'As we prepare for the concert,'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 35, 241.06, 245.103, '처음에는 준비해야 될 게 너무 많아서 걱정이 많이 됐었어요.', 'at first, it felt overwhelming because there was so much to do.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 36, 245.494, 254.654, '최대한 진짜 최고치를 끌어올리고 싶고 정말 열심히 준비해서 좋은 무대를 보여 드리고 싶습니다.', 'But we want to bring everything to the best possible level and show you an amazing stage.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 37, 255.72, 260.527, '그 귀한 시간이 정말 아깝지 않도록 보여 드리고 싶어요.', 'I want this concert to be a performance that makes your precious time truly worthwhile.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 38, 261.695, 266.328, '그러면 이번 영상 일기도 여기서 마치도록 하겠습니다.', 'That''s it for today''s video diary.'),
((SELECT id FROM videos WHERE youtube_id = 'DtK-CkwNHSY'), 39, 266.932, 271.705, '봐주신 분들 너무 감사합니다. 안녕!', 'Thank you so much to everyone who watched. Bye!');

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '영통 팬사', 0, 6, 'video call fan sign (fan meeting via video call)', '저는 지금 영통 팬사를 끝나고 이렇게 영상 일기를 찍고 있습니다.', 8.519, '', '영통 = 영상통화 (video call), 팬사 = 팬사인회 (fan sign event). Common idol fandom abbreviation.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 2
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '찾아뵙는', 0, 16, 'to visit/meet (humble form)', '오랜만에 이렇게 영상 일기로 찾아뵙는 거 같은데요. 여러분들 보고 싶으셨죠?', 15.28, '', '찾아뵙다 = humble form of 찾아보다. Shows respect toward the audience.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 3
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '컴백', 0, 6, 'comeback (music release/return)', '약간 이제 컴백 이후로 영상 일기가 처음인 거 같은데요.', 25.41, '', 'Konglish from English ''comeback''. In K-pop, refers to releasing new music after a hiatus.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 5
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '빵 투어', 0, 21, 'bread tour (bakery hopping trip)', '최근에 제가 또 대전에 시그널 찍으러 빵 투어를 갔잖아요.', 36.69, '', '투어 is Konglish from ''tour''. 빵 투어 = visiting famous bakeries.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 7
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '성심당', 0, 3, 'Seongsimdang (famous Daejeon bakery)', '진짜 성심당도 가고 근처에 맛집도 가고 이렇게 해서 되게 놀랐던 시그널 촬영이었고요.', 70.027, '', 'One of Korea''s most iconic bakeries, located in Daejeon since 1956.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 12
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '뿌듯해하고', 0, 26, 'feeling proud/satisfied', '되게 신유 언니도 그렇고 하연이도 그렇고 되게 뿌듯해하고 즐거워했던 촬영이었던 거 같습니다.', 79.119, '', '뿌듯하다 = to feel proud/fulfilled. -해하다 form shows observed emotion in others.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 13
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '당황스러웠는데', 0, 17, 'was flustered/shocked', '그래서 이거 뭐지? 진짜 너무 당황스러웠는데 뭔가 감사했던 일이었어요.', 113.316, '', '당황스럽다 = to be flustered/embarrassed. -스럽다 suffix turns nouns into adjectives.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 17
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '헷갈리는', 0, 28, 'confusing / hard to tell apart', '뭔가 갑자기 제가 내가 박시온인지 빵시온인지 약간 헷갈리는 그런 느낌이었고요.', 141.612, '', '헷갈리다 = to be confused/mixed up. Very common colloquial verb.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 21
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '셋리', 0, 18, 'setlist (concert song lineup)', '멤버들도 말했다시피 진짜 콘서트 셋리가 예전이랑 좀 많이 다를 거고', 154.967, '', 'Abbreviated Konglish from ''setlist''. K-pop fans commonly use this term.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 23
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '알차게', 0, 11, 'in a fulfilling/packed way', '또 그것만큼 저희가 알차게 준비를 하고 있으니까 다들 많이 기대해 주시고', 162.862, '', '알차다 = to be substantial/fulfilling. Implies content that is rich and well-prepared.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 24
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '어이가 없게', 0, 12, 'in a ridiculously/absurdly (funny) way', '저희 문 유닛이 되게 어이가 없게 웃긴 멤버들이 다 모여 있거든요.', 215.478, '', '어이(가) 없다 = to be absurd/dumbfounding. 어이 is hardly used outside this phrase, and 어처구니(가) 없다 means the same. On its own it usually complains about something so unreasonable that you don''t know what to say, as in 어이가 없네 ''unbelievable''. Here 어이가 없게 modifies 웃긴 ''funny'', so it is positive: the members are so funny that it''s ridiculous. 황당하다 is close, but describes the situation as absurd more than your speechless reaction to it.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 30
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '케미', 0, 9, 'chemistry (interpersonal dynamics)', '그래서 진짜 이 케미를 웨이브 여러분들께 진짜 보여 드리고 싶은데 되게 아쉬운 거 같아요.', 221.079, '', 'Konglish from ''chemistry''. Used in K-pop/variety to describe fun group dynamics.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 31
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '아쉬운', 0, 40, 'regrettable / a shame', '그래서 진짜 이 케미를 웨이브 여러분들께 진짜 보여 드리고 싶은데 되게 아쉬운 거 같아요.', 221.079, '', '아쉽다 = to feel regret/disappointment about something lacking. Very versatile emotional word.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 31
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '최고치를 끌어올리고', 0, 7, 'to push to the highest level', '최대한 진짜 최고치를 끌어올리고 싶고 정말 열심히 준비해서 좋은 무대를 보여 드리고 싶습니다.', 245.494, '', '최고치 = peak/maximum value (최고 + 치). 끌어올리다 = to pull up/raise.'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 36
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '아깝지 않도록', 0, 12, 'so that it''s not a waste', '그 귀한 시간이 정말 아깝지 않도록 보여 드리고 싶어요.', 255.72, '', '아깝다 = to feel something is wasted/too precious to lose. -지 않도록 = so that it won''t be~'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 37
  WHERE v.youtube_id = 'DtK-CkwNHSY';

INSERT INTO videos (user_id, youtube_id, title, channel_name, channel_id, duration, language1, language2, vss_id1, vss_id2, edited_at)
VALUES ((SELECT id FROM users WHERE username = 'dev'), 'E8KM2qWSUS0', '명절에 모인 성격 다른 오자매, 평화는 없었습니다 [ EN JP CN ]', 'tripleS official', 'UCJnL-TBcsYrF2SLs7tmiC8Q', 642, 'ko', 'en', '.ko', '.en', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

INSERT INTO captions (video_id, idx, begin, end, text1, text2) VALUES
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 0, 0, 1.594, '우리는 성이 뭐야?', 'What''s our last name?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 1, 1.594, 2.363, '모!', 'Mo!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 2, 2.363, 2.891, '모...?', 'Mo..?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 3, 2.891, 5.591, '(도망)', '(Escapes)'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 4, 5.594, 6.924, '언니 방금 저 무시한 거죠?', 'Unnie, did you just ignore me?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 5, 6.924, 9.429, '아 한 번만! 기회를 줘~~', 'Ahhh, one more time!! Give me another chance~~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 6, 9.429, 10.33, '공유빈, 아웃.', 'Gong YuBin, OUT.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 7, 10.33, 11.924, '너 악몽 꿨어?', 'Did you have a nightmare or something?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 8, 11.924, 15.891, '꿈도 꾸지 마~~!', 'Don''t even think about it, girl~~!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 9, 15.914, 21.221, '(명절에 모인 오자매 소개)', '[Introducing the five sisters gathered for the holiday]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 10, 22.957, 25.33, '아 배고파 어떡해', 'Ugh, I''m so hungry. What should we do?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 11, 25.33, 26.858, '밥 먹자', 'Let''s eat.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 12, 26.858, 28.231, '누구야?', 'Who did it?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 13, 29.429, 31.495, '누가 내 두바이 쿠키 먹었어?', 'Who ate my Dubai chewy cookie?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 14, 31.495, 33.726, '두바이 쿠키가 있었어? 언제?', 'Wait, there was Dubai chewy cookies?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 15, 33.726, 35.396, '어디에 있었는데...?', 'Where was it...?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 16, 35.396, 37.33, '어? ''언제''라고 말하는 거 보니까 쟤가 수상해', 'Didn''t you just say "when"? Isn''t she suspicious?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 17, 37.333, 39.33, '아니 ''어디에''라 했어요, ''어디에''', 'I said "w-where," though... LOL'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 18, 39.33, 40.957, '''어디에''라 했어요', 'She said "w-where."'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 19, 40.957, 42.165, '당황했다~~', 'She''s panicking~~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 20, 42.165, 43.429, '아 진짜 언니였어요, 언니?', 'Was it you, Unnie?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 21, 43.429, 44.693, '나 아니야', 'It wasn''t me.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 22, 44.693, 46.099, '아니 진짜야 나', 'I''m serious.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 23, 46.099, 49, '나 진짜 아니야', 'I swear it wasn''t me.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 24, 49, 52.924, '(오늘의 가족 회의 주제: 누가 채원이의 두바이 쿠키를 먹었나?)', '(Today''s family meeting topic: Who ate Chaewon''s Dubai chewy cookie?)'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 25, 52.924, 56.594, '전주에서부터 줄을 제가 이렇게 서서 온 거란 말이에요', 'I waited forever in line to buy it.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 26, 56.594, 58.396, '근데 그걸 지금 먹은 거란 말이에요', 'And someone ate it!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 27, 58.396, 61.693, '제가 한번 꽂히면 직진하는 스타일이라 가지고', 'When I get into something, I go ALL in... LOL'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 28, 61.693, 64.825, '(대사에 중독된 사람)', '[Addicted to dramatic lines]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 29, 64.825, 68.198, '난 진짜 아니야. 나는 애초에 두바이 쿠키를 안 좋아해', 'It really wasn''t me. I don''t even like Dubai chewy cookies.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 30, 68.198, 69.627, '알잖아', 'You know that.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 31, 69.627, 70.825, '그렇긴 해', 'Okay, that''s true.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 32, 70.825, 73.924, '근데 언니 저번에 제가 새벽에 언니 두바이 쿠키 사서 먹는 거 봤어요', 'But I saw you buy Dubai chewy cookies late at night and eat it the other day.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 33, 73.924, 75.132, '안 좋아한다면서', 'Didn''t you say you don''t like it?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 34, 75.132, 76.363, '뭐?!', 'What?!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 35, 76.363, 78, '너 악몽 꿨어?', 'Did you have a nightmare?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 36, 78, 84.759, '안 좋아하는 척 컨셉 잡느라 힘들었네... 하면서 집에서 혼자 몰래 방에서 먹을 것 같아. 진짜', 'She''s pretending not to like it is exhausting... and then ate it alone in her room.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 37, 84.759, 86.759, '잠시 언쟁이 있었습니다', 'There was a bit of an argument.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 38, 86.759, 89.495, '저는 처음부터 모든 걸 알고 있었습니다', 'Honestly, I knew everything from the start.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 39, 89.495, 90.858, '이런 일이 정말 많았어요', 'This kind of thing happens all the time.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 40, 90.858, 92.693, '누가 몽유병이 있나 보다', 'Is someone sleepwalking or something?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 41, 92.693, 94.297, '언니 어제 뭐 했어 그러면?', 'Unnie, what were you doing last night?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 42, 94.297, 95.792, '어이...', 'Umm...'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 43, 97.165, 97.96, '입술이 떨어져서', 'Your lips are shaking.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 44, 97.963, 99.528, '진짜 떨어져', 'They''re REALLY shaking.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 45, 99.528, 101.033, '(입술: 파르르)', '[Lips: trembling]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 46, 101.033, 102.396, '하하하하', 'Hahahaha'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 47, 102.396, 105.261, '봤지. 내가 거짓말하면 이렇게 된다니까. 나 거짓말 못 해', 'See? My lips shake when I lie. I can''t lie.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 48, 105.264, 108.033, '나 어제 새벽에 돌아와 가지고... 새벽에 돌아와서 먹었나?', 'I came home late last night... You came home late and ate it, didn''t you?!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 49, 108.033, 109.66, '어제 힘들어서 먹었네!', 'You were tired so you ate it!!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 50, 109.66, 114.145, '먹은 거 아니야? 둘이가 어제 새벽에 레슨 끝나고 들어왔잖아', 'Didn''t you eat it in your sleep? You two came home after late-night practice, remember?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 51, 114.145, 117.36, '우리 기절했어. 바로 기절했어', 'We passed out. Totally passed out.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 52, 117.363, 118.825, '씻지도 못했어', 'We didn''t even shower.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 53, 118.825, 120.759, '야 그건 좀...', 'That''s... kind of gross.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 54, 120.759, 124.429, '아니야! 나한테 붙어 있지 말아 주세요', 'No! Please step back.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 55, 124.429, 126.363, '넌 뭐 했어? 동생', 'And what were YOU doing, little sister?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 56, 126.363, 127.627, '왜 내가 네 동생이야?', 'Why am I your little sister?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 57, 127.627, 129.264, '내가 5초 빨리 태어났잖아', 'I was born 5 seconds earlier!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 58, 129.264, 130.33, '뭔 5초야?', 'What do you mean 5 seconds?!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 59, 130.33, 131.792, '동생이지. 어떻게 보면 네가 빨리 태어난 거 같아', 'You obviously look like the younger one.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 60, 131.792, 134.66, '(싸움 아님, 일상 대화)', '(Not a fight, just normal conversation)'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 61, 134.66, 140.099, '채원이와 쌍둥이인 점에 대해서 어... 조금 힘든 부분이 많은 거 같아요', 'Being ChaeWon''s twin is honestly exhausting.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 62, 140.099, 144.033, '솔직히 말해서 5초 빨리 태어난 게 말이 안 되잖아요', 'Does it even make sense, 5 seconds earlier?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 63, 144.033, 145.759, '그래서 자꾸 자기가 5초...', 'She keeps saying 5 seconds...'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 64, 145.759, 147.891, '그거 엄마 말실수 한 거거든요', 'Mom just misspoke once!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 65, 147.894, 152.594, '엄마가 그냥 뭐 ''5초 누가 빨리 태어났더라, 어 채원인가?'' 이렇게 얘기했는데', 'She said, "Who was born first again? Was it ChaeWon?"'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 66, 152.594, 155, '그거 가지고 지금 자기가 자꾸 언니라고', 'And now she claims she''s the older sister.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 67, 155, 156.891, '야 5초 빨리 태어났으니까!', 'I WAS born 5 seconds earlier!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 68, 156.891, 159.858, '(흥분하면 발음이 꼬이는 편)', '[Her pronunciation gets messy when she''s flustered]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 69, 159.858, 161.066, '나 아니야', 'No, it wasn''t me'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 70, 161.066, 163.66, '너 어제 뭐 했어? 나 너랑 같이 잤잖아', 'Then what were you doing last night? I was sleeping next to you!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 71, 163.66, 165.693, '그러니까 내가 잠든 사이에 나간 거 아니야?', 'Maybe you left while I was asleep?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 72, 165.693, 166.396, '그러기까지 난...', 'I not even...'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 73, 166.396, 167.66, '두바이 쿠키 중독자가 아니야', 'addicted to Dubai chewy cookies.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 74, 167.66, 170.429, '거짓말하지 마 너도 다섯 개 먹었다며 저번에', 'Don''t lie. You said you ate five of them before.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 75, 170.429, 171.924, '(들통)', '[Busted]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 76, 171.924, 174.627, '아 힙하지 않게 두바이 쿠키 때문에 그러지 말자 진짜', 'This isn''t hip at all. Let''s seriously stop fighting over cookies.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 77, 174.627, 176.165, '(충격)', '[Shocked]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 78, 176.165, 177.462, '너잖아... 너', 'It was you... you.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 79, 179.531, 181.398, '두바이 쿠키 먹은 거 너잖아!', 'You''re the one who ate the Dubai chewy cookies!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 80, 181.401, 183.264, '(또)', '[Again]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 81, 183.264, 184.66, '그냥 하나 사', 'Just buy another one.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 82, 184.66, 186.561, '그거 내가 웨이팅해서 산 거란 말이야', 'I waited in line for that one!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 83, 186.564, 189.132, '요즘 웨이팅 없는 곳 있어. 거기서 사', 'You can get it without lining up these days. Just buy it there.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 84, 189.132, 191.363, '아니 난 꼭 거기서 먹고 싶었던 거야', 'No, I wanted THAT one.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 85, 191.363, 192.462, '아 쉽네~', 'Too baaad~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 86, 192.462, 193.264, '(!!!)', '[!!!]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 87, 193.264, 195.429, '언니 방금 진짜 힙 빠졌어요. 한번 더 해 주세요', 'Unnie, that was so hip just now. Please do it again.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 88, 195.429, 196.429, '아~ 쉽네~', 'Aaaah, shee-ep~ (Too baaad~)'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 89, 196.429, 197.264, '아~ 쉽네~', 'Aaaah, shee-ep~ (Too baaad~)'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 90, 198.726, 201.264, '나가면 후회할 것 같은데', 'I feel like I''m going to regret this if it airs. LOL'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 91, 201.264, 207.396, '이번에 솔로지옥 6에 출연하게 된 공유빈입니다', 'Hello, I''m Gong YuBin, and I''ll be appearing on Singles Inferno 6.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 92, 207.396, 212.693, '뭐 항상 무리하고 후회하고 그런 거 아니겠습니까, 인생이', 'Well... I always overdo things and regret it. Isn''t that just life?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 93, 212.693, 216.594, '아무튼 오늘 안에 꼭 범인을 찾을 거야. 나는', 'Anyway, we are definitely finding the culprit today.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 94, 216.594, 218.693, '밥 시킬까?', 'Should we order food?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 95, 218.693, 219.66, '응', 'Yeah?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 96, 219.66, 221.231, '언니 그 제 역할이에요', 'Hey, that was MY line.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 97, 221.231, 222.66, '(역할극에 진심인 편)', '[Very into these roleplays]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 98, 222.66, 225.099, '언니들 우리 랜덤으로 밥 시키는 거 어때요?', 'Unnies, how about we order randomly?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 99, 225.099, 226.396, '그런 게 하고 싶어?', 'You want to try something like that?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 100, 226.396, 228.528, '네. 요새 유행이잖아요. MZ', 'It''s trending these days. Very MZ-core.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 101, 228.528, 231.924, '막내가 그렇게 랜덤으로 밥 시키고 싶으면 애교 좀 부려 봐', 'If the youngest wants random ordering that badly, show us some aegyo first.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 102, 231.924, 233.198, '그래 5초 동생~', 'Yeah, 5-second little sis~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 103, 233.198, 235.132, '그런 거 안 해요, 힙합인들은', 'Hip-hop people don''t do stuff like that.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 104, 235.132, 237.066, '야, 그럼 한번 랩으로 해 봐', 'Then try it in rap.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 105, 237.066, 238.099, '(어이없음)', '[How ridiculous]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 106, 238.099, 241.858, '요! 오늘 우리 랜덤으로 밥밥밥 시켜예~', 'Yo! Today we''re going random, ordering food, food, food, yeah~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 107, 242.891, 245.429, '(이게 랩, 랩, 랩, 예)', '(This is rap, rap, rap, yeah)'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 108, 245.432, 250.924, '야 진짜 나 진짜 별론데요. 그게 랩인가? 소민이가 오늘 보여준 랩의 실력은 형편이 없었어요', 'You call that rap? LOL SuMin''s rap skills today were... tragic.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 109, 250.924, 252.66, '비트 한번 주세요', 'Drop the beat.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 110, 252.66, 256.165, '요! MC 갸루~', 'Yo! MC gyaru~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 111, 256.165, 257.462, '(잠깐 흔들림)', '[Momentarily falters]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 112, 257.462, 260.396, '내가 여기에 오점령하러 왔다~', 'I came here to take over this place~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 113, 260.396, 262, '핑크 호피 입고!', 'Rocking pink leopard print!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 114, 262, 265.132, '번니테일 한 두바이 쿠키만 먹는~', 'You with the ponytail(?) stuffing yourself with Dubai chewy cookies~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 115, 265.132, 266.825, '두리안이나 먹어~', 'Go eat some durian instead.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 116, 266.825, 268.825, '두바이 쿠키 말고 두리안! 스끄르~', 'Not Dubai chewy, duri-an! Skrrr~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 117, 268.825, 271.462, '(MC 갸루의 ''두바이 쿠키 말고 두리안'')', '[MC gyaru''s "Dubai chewy cookies, not durian"]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 118, 271.462, 273.33, '나 무시하지 마', 'Don''t ignore me.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 119, 273.33, 274.627, '힙해 힙해 잘했어', 'That was hip, hip. You did great.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 120, 274.627, 276.528, '(잘했음)', '[Well done]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 121, 276.528, 278.792, '언니 방금 저 무시한 거죠?', 'Unnie, you just ignored me, didn''t you?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 122, 278.792, 282.858, '무시 안 했다고~ 내가 칭찬해 준 거잖아', 'I-I didn''t ignore you. I said you did great!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 123, 282.858, 284.526, '감사합니다. 응, 그래', 'Thank you. Yeah.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 124, 284.526, 286.031, '언니한테 까불면 어떡해 막내', 'Why is the youngest talking back to her unnie?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 125, 286.033, 287.495, '(우리는 성이 뭐야 다시 궁금해짐)', '[We suddenly got curious about our last name again]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 126, 287.495, 288.33, '모!', 'Mo!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 127, 288.33, 288.997, '모...?!', 'Mo...?!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 128, 289, 290.132, '''모'' 하우스...', '"Mo" House... LOL'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 129, 290.132, 291.363, '정 아니야? 정', 'Wouldn''t it be Jung? Jung?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 130, 291.363, 294.561, '정씨의 딸들', 'Daughters of Mr. Jung?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 131, 294.561, 297.66, '그거 요즘 막 빙수 이런 거 시킨 사람 있나?', 'Hey, did anyone order shaved ice or something?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 132, 297.66, 300.429, '(무응답)', '[No response]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 133, 300.429, 303.033, '아, 근데 나는 그 와중에 너무 걱정돼', 'Actually, I''m more worried about something else.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 134, 303.033, 306.033, '내 메뉴를 좋아하지 않을까 봐', 'What if no one likes what I ordered?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 135, 306.033, 307.957, '본인이 맛있게 먹으면 되는 거예요', 'As long as you enjoy it, that''s what matters.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 136, 307.957, 308.759, '그렇긴 하네', 'True LOL'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 137, 308.759, 310.132, '(15분 고민, 아직 주문 안 함)', '[15 minutes of debating, still no order placed]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 138, 310.132, 314.132, '고민꼬민하지 마~ 꿀~', 'Don''t overthink it, girl~~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 139, 314.132, 316.429, '...갑자기 조용해지네', '...And the room goes silent.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 140, 316.429, 320.231, '오늘 좀 많이 무리를 한 거 같긴 한데', 'I think the second sister was trying a bit too hard today...'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 141, 320.231, 323.924, '그렇게 웃길 수 있는 건 너무 배워야 되는 점이라고 생각합니다', 'But honestly, her ability to get laughs like that is something to learn from.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 142, 323.924, 325.297, '항상 그렇긴 하고요', 'She''s always like that.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 143, 325.297, 327.693, '항상 귀여워해 주는 언니입니다', 'She always takes care of us.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 144, 327.693, 331.693, '(랜덤 배달 음식 주문 완료)', '(Random delivery food order complete)'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 145, 331.693, 334.231, '그럼 우리 밥 오는 동안 게임하자', 'Let''s play a game while we wait.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 146, 334.231, 335.396, '그래 놀아줄게', 'Sure, I''ll entertain you.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 147, 335.396, 337.858, '언니가 원한다면요~ 들어주지', 'If this unnie wants it, I''ll make it happen.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 148, 337.858, 338.792, '내가 언니고?', 'I''m the unnie though?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 149, 338.792, 341.627, '그러니까 언니가 원한다면 들어준다고', 'That''s why I said if this unnie wants it.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 150, 341.627, 343.693, '그래 이제 언니로 인정하는구나', 'So you finally admit I''m the older one.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 151, 343.693, 345.264, '무슨 게임이냐면...', 'So the game is...'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 152, 345.264, 347.033, '빠밤!', 'Ta-da!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 153, 347.033, 351.198, '두바이 쿠키 못 먹었는데 배달 시켜서 신났네', 'You look happy for someone who didn''t get her Dubai chewy cookies and ended up ordering delivery instead.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 154, 351.198, 356.099, '누가 두바이 쿠키 먹었냐고! 누구야?', 'Who ate my Dubai chewy cookies?!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 155, 356.099, 358.429, '그 게임 할래? 멍냥!', 'Want to play that game? Woof! Meow!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 156, 358.429, 365.231, '(''멍'' = 오른쪽, ''냥'' = 왼쪽으로 이동하면서)', '["Woof" = turn right, "Meow" = turn left while moving]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 157, 365.231, 366.891, '원할 때 바꾸면 돼요', 'You can change direction whenever you want.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 158, 366.891, 372.561, '내가 ''멍'' 하면 이쪽으로 가고, ''냥'' 하면 저쪽으로 가면 돼', 'If you want to go right, shout "Woof!" If you want left, shout "Meow!"'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 159, 372.561, 377.264, '수민이가 ''멍''을 하고 싶으면 린한테, ''냥''을 하고 싶으면 서연 언니한테 하면 돼', 'If SuMin wants to "Woof," she tells Lynn. If she wants "Meow," she tells SoYeon unnie.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 160, 377.264, 378.66, '맞아', 'Right.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 161, 378.66, 380.594, '그래 한번 해보자', 'Let''s try it once.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 162, 380.594, 381.528, '수민이부터 하자', 'SuMin first.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 163, 381.528, 382.132, '냥', 'Woof.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 164, 382.132, 382.627, '멍', 'Woof.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 165, 382.627, 383.231, '멍', 'Woof.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 166, 383.231, 383.825, '멍', 'Woof.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 167, 383.825, 385.165, '(머리가 ''멍~'')', '[Brain going "woof~"]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 168, 385.165, 385.759, '냥', 'Meow.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 169, 385.759, 386.363, '멍!!!', 'Woof!!!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 170, 386.363, 386.792, '냥', 'Meow.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 171, 386.792, 387.297, '멍!!!', 'Woof!!!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 172, 387.297, 387.858, '멍', 'Woof.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 173, 387.858, 388.429, '멍', 'Woof.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 174, 388.429, 389, '냥', 'Meow.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 175, 389, 389.561, '냥', 'Meow.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 176, 389.561, 390.66, '냥~', 'Meow~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 177, 390.66, 392.759, '뭐 한 거예요?', 'What are you doing?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 178, 392.759, 394.231, '왜 안 해? 보고 해야지', 'Why aren''t you playing? You have to look at ChaeWon while doing it.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 179, 394.231, 396.429, '아니 안 보고 해야 되는 거야', 'No, don''t look.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 180, 396.429, 398.132, '속여야지, 이 바보들', 'You have to trick them, you idiots!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 181, 398.132, 401.957, '쟤도 몰라', 'Even ChaeWon didn''t know.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 182, 401.957, 404.66, '난 고개를 같이 하는 줄 알았는데', 'I thought we had to move our heads too.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 183, 404.66, 405.396, '오케이!', 'Okay!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 184, 405.396, 406.594, '수민이부터 하자', 'SuMin first.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 185, 406.594, 407.627, '냥!', 'Meow!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 186, 407.627, 408.33, '멍!', 'Woof!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 187, 408.33, 409.099, '멍!', 'Woof!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 188, 409.099, 410.099, '멍!', 'Woof!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 189, 410.099, 410.759, '멍!', 'Woof!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 190, 410.759, 411.429, '냥!', 'Meow!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 191, 411.429, 411.957, '멍!', 'Woof!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 192, 411.957, 412.627, '냥!', 'Meow!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 193, 412.627, 413.231, '멍!', 'Woof!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 194, 413.231, 413.693, '냥!', 'Meow!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 195, 413.693, 414.264, '멍!!!!', 'WAA-WOOF!!!!!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 196, 414.264, 415.231, '냥멍!!!', 'Meow-woof!!!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 197, 415.231, 417.33, '뭐야?!', 'What was that?!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 198, 417.33, 421.211, '(열정 과다)', '[Too much enthusiasm]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 199, 421.211, 422.922, '레전드~ 왜 그렇게 된 거야?!', 'Legendary. Why did it turn into that?!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 200, 422.924, 424.957, '왜 유빈 언니 대신 대답했어? 냥멍', 'She even answered for YuBin unnie by herself.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 201, 424.957, 425.825, '''냥멍''', '"Meow-woof"'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 202, 425.825, 428.33, '정체성의 혼란! 냥멍', 'I had an identity crisis!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 203, 428.33, 431.957, '아 배고파, 배고파서 머리가 안 돌아가', 'I''m so hungry I can''t think straight.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 204, 431.957, 433.858, '우리 이중모션 하면 돼요', 'Want to try double motion?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 205, 433.858, 435.594, '(반응 갈림)', '[Mixed reactions]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 206, 435.594, 437.218, '이중모션 몰라요? 몰라', 'You don''t know double motion? No.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 207, 437.22, 438.033, '이중모션, 오케이', 'Double motion, okay.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 208, 438.033, 439, '예시! 예시!', 'Example! Example!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 209, 439, 440.462, '웃긴 거 할 거예요? 뭐 할 거예요?', 'Should we make it funny? What theme?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 210, 440.462, 441.594, '웃기게 해야지', 'We should do something funny.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 211, 441.594, 442.561, '웃긴 거?', 'Something funny?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 212, 442.561, 444.759, '아, 그러면 좀 일어나서 하자', 'Then... let''s stand up.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 213, 444.759, 447.132, '(0.1초만에 억지 리액션)', '[Forced reaction in 0.1 seconds]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 214, 447.132, 448.363, '나는 여기 위에 할래!', 'I''ll do it up here!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 215, 448.363, 449.165, '나도 여기서 할래', 'I''ll do it here.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 216, 449.165, 450.528, '오케이~~', 'Okay~~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 217, 450.528, 451.363, '(무리하는 중)', '[Overdoing]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 218, 452.297, 453.231, '나는 모델', 'I''m a model.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 219, 453.231, 454.363, '(딱 맞는 역할)', '[Right up her alley]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 220, 454.363, 455.594, '나는...', 'I''m... LOL'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 221, 455.594, 457.363, '박자도 못 맞춰?', 'You can''t even keep the rhythm?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 222, 457.363, 459.792, '야, 래퍼하면서 박자 하나 못 맞춰?', 'How can a rapper not stay on beat?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 223, 459.792, 462.066, '근데 그건 솔직히 말해서 실수인 거 같아', 'Honestly, I think that was a mistake.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 224, 462.066, 466.099, '아 그... 너무 핼프 같은 실수였습니다', 'Ah... yeah, that was kind of a "hlep" level mistake.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 225, 466.099, 470.066, '넌 애송이 루저~ 갸루 이쁜~', 'You''re just a rookie gyaru. Just powder (gyaru)... LOL'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 226, 470.066, 471.429, '잘못됐죠', 'That''s... not good.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 227, 471.429, 474.066, '누가 힙합을 걔한테 가르쳤는지도 모르겠고', 'I don''t even know who taught her hip-hop.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 228, 474.066, 475.363, '잘못됐어요', 'Not good at all.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 229, 475.363, 481.163, '나는 모델. 나는 삭발. 나는 포니테일', 'I''m a model. I''m bald. I''m a ponytail.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 230, 481.165, 481.957, '너! 너!', 'You! You!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 231, 481.957, 483.429, '아싸~ 포니테일!', 'A-ssa~ ponytail!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 232, 483.429, 485.165, '아싸~ 모델...', 'A-ssa~ model...'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 233, 485.165, 487.726, '(세 명으로는 기본적으로 불가능)', '[Basically impossible with just three people]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 234, 487.726, 489.132, '일단 해봐! 일단 해봐!', 'Just try it first!!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 235, 489.132, 492.294, '일단 해봐~ 일단 해봐', 'Let''s just try it~ Just give it a try!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 236, 492.297, 494.627, '내가 먼저 시작해도 돼? 응', 'Can I go first? Okay, okay.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 237, 494.627, 497, '아이 그라운드 지금부터 시작', 'I Am Ground, starting now.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 238, 497, 498.66, '나는 포니~', 'I''m a pony'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 239, 498.66, 500.393, '나는 삭발!', 'I''m bald!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 240, 500.396, 504.558, '(서연 도망)', '(SeoYeon escapes)'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 241, 504.561, 507.033, '(린도 도망, 2라운드)', '(Lynn escapes too, round 2)'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 242, 507.033, 507.726, '나는 삭발!', 'I''m bald!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 243, 507.726, 509.198, '아싸! 너! 너!', 'A-ssa! you! you!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 244, 512.066, 520.561, '(단체 카오스 시작)', '[Group chaos begins]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 245, 520.561, 522.396, '아하하하하', 'Ahahahahaha'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 246, 522.396, 524.165, '아 눈물 나 진짜', 'I''m literally crying.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 247, 524.891, 526.957, '솔직히 좀 재밌었고요', 'Honestly... it was kind of funny.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 248, 526.957, 531, '아기들이랑 좋은 추억 만들어 줄 수 있어서 좋았고', 'I''m glad we made good memories with the babies.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 249, 531, 533.165, '언니로서 좀 뿌듯했던 거 같아요', 'As an unnie, I felt kind of proud.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 250, 533.165, 534.726, '아기들 놀아줘 가지고', 'I got to play with the babies~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 251, 534.726, 536.957, '흑화했다 지금', 'I''ve turned to the dark side.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 252, 536.957, 538.858, '이~!! 잠깐만...', 'EEE--!! Wait...'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 253, 538.858, 540.462, '(뭔가 나옴)', '[Something emerged]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 254, 540.462, 544.495, '(무음 웃음 스킬 습득)', '(Learned silent-laughter skill)'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 255, 544.495, 546.429, '아싸~ 잡초 뽑아!', 'A-ssa~ pull the weeds!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 256, 546.429, 549.561, '(점점 나락)', '[Spiraling]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 257, 549.561, 552.924, '아 배 아파, 배고파', 'Ahh my stomach hurts, I''m starving...'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 258, 552.924, 554.264, '(눈물 고임)', '[Tears in her eyes]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 259, 554.264, 557.033, '배고파 눈물 나요. 잠깐만... 인줄. 여보세요?', 'I thought it was a pillow. I got a call. Hello?'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 260, 557.033, 560.099, '어 텐션이 아주 높았고, 늘 그렇죠', 'We were super hyper today. Same as always!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 261, 560.099, 563.396, '막내들은 젊으니까 그렇게 텐션 있어야죠', 'The youngest ones need that kind of energy!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 262, 563.396, 565.198, '언니! 언니!', 'Unnie!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 263, 565.198, 566.561, '서연 언니!', 'SoYeon unnie!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 264, 566.561, 568, '''모'' 서연', '"Mo" SoYeon.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 265, 568, 571.231, '제가 봤을 때 기절시켜야 돼요', 'From what I can see... We need to knock them out!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 266, 571.231, 573.462, '갈수록 철이 없어지고 있거든요', 'They''re getting more and more wild.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 267, 573.462, 577.132, '이게 어떻게 된 건지 저도 모르겠는데 제 탓은 아닌 거 같습니다', 'I don''t know how this happened, but I don''t think it''s my fault.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 268, 577.132, 582.066, '아이 그라운드 지금부터 시작. 아싸~ 꼬끼오!', 'I Am Ground, starting now. A-ssa~~ cock-a-doodle-doo!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 269, 582.066, 584.891, '아싸~ 강남스타일!', 'A-ssa~~ Gangnam Style!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 270, 584.891, 587.561, '아싸~ 앞머리!', 'A-ssa~~ bangs!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 271, 587.561, 590.099, '아이 그라운드 지금부터 시작!', 'I Am Ground, starting now!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 272, 590.099, 595.627, '(아까보다 더 격렬)', '[Even more intense than before]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 273, 595.627, 598.51, '(우리도 어떻게 이 지경이 됐는지 모르겠습니다)', '(We also don''t know how it came to this.)'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 274, 598.513, 603.198, '한번 더 하자! 아 빨리 하자! 아 재밌어 이거!', 'Again! Hurry, let''s go!!! This is so fun!!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 275, 603.198, 605.825, '아이 그라운드 지금부터 시작!', 'I Am Ground, starting now!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 276, 605.825, 607.363, '아싸~ 강남스타일!', 'A-ssa~ Gangnam Style!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 277, 607.363, 608.66, '아싸~ 너! 너!', 'A-ssa~ you! You!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 278, 608.66, 610.066, '아싸~ 꼬끼오!', 'A-ssa~ cock-a-doodle-doo!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 279, 610.066, 611.363, '아싸~ 앞머리!', 'A-ssa~ bangs!'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 280, 611.363, 613.693, '(진행 불가)', '[Cannot proceed]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 281, 613.693, 615.528, '(여전히 진행 불가)', '[Still cannot proceed]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 282, 615.528, 618.033, '아 한 번만! 기회를~~', 'Ahhh, one more time!! Give me another chance~~'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 283, 618.033, 618.924, '공유빈, 아웃.', 'Gong YuBin, OUT.'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 284, 618.924, 623.726, '(다음 회에 계속...)', '[To be continued...]'),
((SELECT id FROM videos WHERE youtube_id = 'E8KM2qWSUS0'), 285, 623.726, 642.363, '(2화 예고)', '[Episode 2 Preview]');

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '두바이 쿠키', 0, 5, 'Dubai (chewy) cookie — viral Korean snack trend', '누가 내 두바이 쿠키 먹었어?', 29.429, '', '두바이 초콜릿/쿠키 — a food trend that went viral in Korea'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 13
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '몽유병', 0, 3, 'sleepwalking (somnambulism)', '누가 몽유병이 있나 보다', 90.858, '', '몽(夢) dream + 유(遊) wander + 병(病) illness'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 40
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '꽂히면', 0, 6, 'to get obsessed with / hooked on something', '제가 한번 꽂히면 직진하는 스타일이라 가지고', 58.396, '', '꽂히다 (lit. to get stuck/pierced) — colloquial for becoming fixated'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 27
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '직진', 0, 10, 'going straight / charging ahead without hesitation', '제가 한번 꽂히면 직진하는 스타일이라 가지고', 58.396, '', '직(直) straight + 진(進) advance — used colloquially for going all-in'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 27
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '기절했어', 0, 3, 'passed out / fainted (used hyperbolically for falling asleep instantly)', '우리 기절했어. 바로 기절했어', 114.145, '', '기절(氣絕) — commonly used as slang for ''fell asleep immediately'''
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 51
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '웨이팅', 0, 6, 'waiting (in line) — Konglish from English ''waiting''', '그거 내가 웨이팅해서 산 거란 말이야', 184.66, '', 'Konglish: 웨이팅하다 = to wait in line (especially for restaurants/shops)'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 82
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '애교', 0, 23, 'aegyo — cute/charming behavior', '막내가 그렇게 랜덤으로 밥 시키고 싶으면 애교 좀 부려 봐', 228.528, '', '애교 부리다 = to act cute; a core K-culture concept'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 101
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '형편이 없었어요', 0, 43, 'was terrible / hopeless (lit. ''had no prospects'')', '야 진짜 나 진짜 별론데요. 그게 랩인가? 소민이가 오늘 보여준 랩의 실력은 형편이 없었어요', 245.432, '', '형편없다 — describes something pathetically bad'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 108
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '갸루', 0, 6, 'gyaru — Japanese subculture fashion style', '요! MC 갸루~', 252.66, '', 'From Japanese ギャル (gal) — a flashy/cute fashion subculture'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 110
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '흑화했다', 0, 0, 'turned to the dark side / went evil', '흑화했다 지금', 534.726, '', '흑(黑) black + 화(化) transform — internet slang from webtoons/games for a character turning evil'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 251
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '뿌듯했던', 0, 7, 'felt proud / gratified', '언니로서 좀 뿌듯했던 거 같아요', 531, '', '뿌듯하다 — warm proud feeling, often used by seniors about juniors'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 249
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '범인', 0, 12, 'culprit / criminal', '아무튼 오늘 안에 꼭 범인을 찾을 거야. 나는', 212.693, '', '범(犯) crime + 인(人) person — used playfully here in their roleplay'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 93
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '언쟁', 0, 3, 'argument / verbal dispute', '잠시 언쟁이 있었습니다', 84.759, '', '언(言) words + 쟁(爭) fight — a formal word for argument'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 37
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '철이 없어지고', 0, 4, 'becoming immature / losing common sense', '갈수록 철이 없어지고 있거든요', 571.231, '', '철이 없다 = to be immature/thoughtless (lit. ''lacking iron/sense'')'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 266
  WHERE v.youtube_id = 'E8KM2qWSUS0';

INSERT INTO bookmarks (id, video_id, caption_id, text, side, offset, translation, context, timestamp, etymology, notes)
SELECT lower(hex(randomblob(16))), v.id, c.id, '까불면', 0, 5, 'to act up / be cheeky / mess around', '언니한테 까불면 어떡해 막내', 284.526, '', '까불다 — colloquial for behaving cheekily, often said to younger people'
  FROM videos v JOIN captions c ON c.video_id = v.id AND c.idx = 124
  WHERE v.youtube_id = 'E8KM2qWSUS0';

