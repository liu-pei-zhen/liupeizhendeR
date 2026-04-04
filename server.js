const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const PORT = 3000;
const SECRET_KEY = 'siyu-secret-key-2026';

app.use(cors());
app.use(express.json());

// 数据文件路径
const dataDir = path.join(__dirname, 'data');
const usersFile = path.join(dataDir, 'users.json');
const videosFile = path.join(dataDir, 'videos.json');
const livesFile = path.join(dataDir, 'lives.json');
const messagesFile = path.join(dataDir, 'messages.json');

// CP 数据文件路径
const cpUsersFile = path.join(dataDir, 'cp-users.json');
const cpMatchesFile = path.join(dataDir, 'cp-matches.json');
const cpTestsFile = path.join(dataDir, 'cp-tests.json');
const cpPostsFile = path.join(dataDir, 'cp-posts.json');
const cpMessagesFile = path.join(dataDir, 'cp-messages.json');
const smUsersFile = path.join(dataDir, 'sm-users.json');

// 初始化数据目录（Railway 环境可能无法写入，忽略错误）
try {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);
} catch (e) {}

const initDataFiles = () => {
  try {
    if (!fs.existsSync(usersFile)) fs.writeFileSync(usersFile, JSON.stringify([]));
    if (!fs.existsSync(videosFile)) fs.writeFileSync(videosFile, JSON.stringify([]));
    if (!fs.existsSync(livesFile)) fs.writeFileSync(livesFile, JSON.stringify([]));
    if (!fs.existsSync(messagesFile)) fs.writeFileSync(messagesFile, JSON.stringify([]));
    if (!fs.existsSync(cpUsersFile)) fs.writeFileSync(cpUsersFile, JSON.stringify([]));
    if (!fs.existsSync(cpMatchesFile)) fs.writeFileSync(cpMatchesFile, JSON.stringify([]));
    if (!fs.existsSync(cpTestsFile)) fs.writeFileSync(cpTestsFile, JSON.stringify([]));
    if (!fs.existsSync(cpPostsFile)) fs.writeFileSync(cpPostsFile, JSON.stringify([]));
    if (!fs.existsSync(cpMessagesFile)) fs.writeFileSync(cpMessagesFile, JSON.stringify([]));
    if (!fs.existsSync(smUsersFile)) fs.writeFileSync(smUsersFile, JSON.stringify([]));
  } catch (e) {}
};

initDataFiles();

const readData = (file) => {
  try {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify([]));
      return [];
    }
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    return [];
  }
};
const writeData = (file, data) => {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  } catch (e) {
    // Railway ephemeral filesystem - ignore write errors
  }
};

// 默契测试题目
const TEST_QUESTIONS = [
  { id: 1, question: '周末最喜欢的放松方式？', options: ['宅家追剧', '户外运动', '社交聚会', '学习新技能'] },
  { id: 2, question: '理想中的约会形式？', options: ['浪漫晚餐', '一起旅行', '看电影', '一起做饭'] },
  { id: 3, question: '对未来的规划？', options: ['事业为重', '家庭优先', '活在当下', '两者兼顾'] },
  { id: 4, question: '处理冲突的方式？', options: ['冷静沟通', '暂时回避', '直接解决', '找朋友倾诉'] },
  { id: 5, question: '最喜欢的美食类型？', options: ['中餐', '西餐', '日韩料理', '火锅烧烤'] }
];

const calculateCompatibility = (answers1, answers2) => {
  let matchCount = 0;
  for (let i = 0; i < answers1.length; i++) {
    if (answers1[i] === answers2[i]) matchCount++;
  }
  return Math.round((matchCount / answers1.length) * 100);
};

// ==================== 原有 API（兼容斯木）====================

app.post('/api/auth/register', (req, res) => {
  const { phone, password, nickname, app } = req.body;
  if (!phone || !password || !nickname) return res.status(400).json({ error: '缺少必要字段' });
  
  const targetFile = app === 'cp' ? cpUsersFile : (app === 'sm' ? smUsersFile : usersFile);
  const users = readData(targetFile);
  if (users.find(u => u.phone === phone)) return res.status(400).json({ error: '手机号已注册' });
  
  const hashedPassword = bcrypt.hashSync(password, 10);
  const newUser = {
    id: Date.now().toString(), phone, password: hashedPassword, nickname, avatar: null,
    app: app || 'siyu', followers: 0, following: 0, likes: 0, createdAt: new Date().toISOString()
  };
  
  users.push(newUser);
  writeData(targetFile, users);
  const token = jwt.sign({ id: newUser.id, phone, app: newUser.app }, SECRET_KEY, { expiresIn: '7d' });
  
  res.json({ success: true, user: { id: newUser.id, phone, nickname, app: newUser.app }, token });
});

app.post('/api/auth/login', (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password) return res.status(400).json({ error: '缺少必要字段' });
  
  let user = null;
  const cpUsers = readData(cpUsersFile);
  user = cpUsers.find(u => u.phone === phone);
  let targetFile = cpUsersFile;
  
  if (!user) {
    const smUsers = readData(smUsersFile);
    user = smUsers.find(u => u.phone === phone);
    if (user) targetFile = smUsersFile;
  }
  
  if (!user) {
    const siyuUsers = readData(usersFile);
    user = siyuUsers.find(u => u.phone === phone);
    if (user) targetFile = usersFile;
  }
  
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: '手机号或密码错误' });
  }
  
  const token = jwt.sign({ id: user.id, phone, app: user.app || 'siyu' }, SECRET_KEY, { expiresIn: '7d' });
  res.json({ success: true, user: { id: user.id, phone: user.phone, nickname: user.nickname, app: user.app || 'siyu' }, token });
});

app.get('/api/users/:id', (req, res) => {
  const users = readData(usersFile);
  const user = users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  res.json({ id: user.id, phone: user.phone, nickname: user.nickname, avatar: user.avatar, followers: user.followers, following: user.following, likes: user.likes });
});

// ==================== CP 用户 API ====================

app.post('/api/cp/auth/register', (req, res) => {
  const { phone, password, nickname, gender, birthday, avatar, bio, interests } = req.body;
  if (!phone || !password || !nickname || !gender) return res.status(400).json({ error: '缺少必要字段（phone, password, nickname, gender）' });
  
  const cpUsers = readData(cpUsersFile);
  if (cpUsers.find(u => u.phone === phone)) return res.status(400).json({ error: '手机号已注册' });
  
  const hashedPassword = bcrypt.hashSync(password, 10);
  const newUser = {
    id: Date.now().toString(), phone, password: hashedPassword, nickname,
    gender, birthday: birthday || null, avatar: avatar || null, bio: bio || '',
    interests: interests || [], app: 'cp', followers: 0, following: 0, likes: 0,
    createdAt: new Date().toISOString()
  };
  
  cpUsers.push(newUser);
  writeData(cpUsersFile, cpUsers);
  const token = jwt.sign({ id: newUser.id, phone, app: 'cp' }, SECRET_KEY, { expiresIn: '7d' });
  
  res.json({ success: true, user: { id: newUser.id, phone, nickname, gender, birthday, avatar, bio, interests, app: 'cp' }, token });
});

app.post('/api/cp/auth/login', (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password) return res.status(400).json({ error: '缺少必要字段' });
  
  const cpUsers = readData(cpUsersFile);
  const user = cpUsers.find(u => u.phone === phone);
  if (!user || !bcrypt.compareSync(password, user.password)) return res.status(401).json({ error: '手机号或密码错误' });
  
  const token = jwt.sign({ id: user.id, phone, app: 'cp' }, SECRET_KEY, { expiresIn: '7d' });
  res.json({ success: true, user: { id: user.id, phone: user.phone, nickname: user.nickname, gender: user.gender, birthday: user.birthday, avatar: user.avatar, bio: user.bio, interests: user.interests, app: 'cp' }, token });
});

app.get('/api/cp/users', (req, res) => {
  const currentUserId = req.query.exclude;
  const cpUsers = readData(cpUsersFile);
  let users = cpUsers.map(u => ({ id: u.id, nickname: u.nickname, gender: u.gender, birthday: u.birthday, avatar: u.avatar, bio: u.bio, interests: u.interests, createdAt: u.createdAt }));
  if (currentUserId) users = users.filter(u => u.id !== currentUserId);
  res.json(users);
});

app.get('/api/cp/users/:id', (req, res) => {
  const cpUsers = readData(cpUsersFile);
  const user = cpUsers.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  res.json({ id: user.id, phone: user.phone, nickname: user.nickname, gender: user.gender, birthday: user.birthday, avatar: user.avatar, bio: user.bio, interests: user.interests, followers: user.followers, following: user.following, likes: user.likes, createdAt: user.createdAt });
});

app.put('/api/cp/users/:id', (req, res) => {
  const { nickname, avatar, bio, birthday, interests } = req.body;
  const cpUsers = readData(cpUsersFile);
  const userIndex = cpUsers.findIndex(u => u.id === req.params.id);
  if (userIndex === -1) return res.status(404).json({ error: '用户不存在' });
  
  if (nickname) cpUsers[userIndex].nickname = nickname;
  if (avatar !== undefined) cpUsers[userIndex].avatar = avatar;
  if (bio !== undefined) cpUsers[userIndex].bio = bio;
  if (birthday !== undefined) cpUsers[userIndex].birthday = birthday;
  if (interests !== undefined) cpUsers[userIndex].interests = interests;
  
  writeData(cpUsersFile, cpUsers);
  res.json({ success: true, user: cpUsers[userIndex] });
});

// ==================== CP 匹配 API ====================

app.post('/api/cp/match', (req, res) => {
  const { fromUserId, toUserId, action } = req.body;
  if (!fromUserId || !toUserId || !action) return res.status(400).json({ error: '缺少必要字段' });
  
  const matches = readData(cpMatchesFile);
  const cpUsers = readData(cpUsersFile);
  const fromUser = cpUsers.find(u => u.id === fromUserId);
  const toUser = cpUsers.find(u => u.id === toUserId);
  if (!fromUser || !toUser) return res.status(404).json({ error: '用户不存在' });
  
  if (action === 'skip') {
    const existingMatch = matches.find(m => (m.fromUserId === fromUserId && m.toUserId === toUserId) || (m.fromUserId === toUserId && m.toUserId === fromUserId));
    if (!existingMatch) {
      matches.push({ id: Date.now().toString(), fromUserId, toUserId, status: 'skipped', compatibility: null, createdAt: new Date().toISOString() });
      writeData(cpMatchesFile, matches);
    }
    return res.json({ success: true, action: 'skipped' });
  }
  
  const mutualLike = matches.find(m => m.fromUserId === toUserId && m.toUserId === fromUserId && m.status === 'pending');
  if (mutualLike) {
    const compatibility = mutualLike.compatibility || 0;
    if (compatibility >= 60) {
      mutualLike.status = 'matched';
      mutualLike.matchedAt = new Date().toISOString();
      const myMatch = matches.find(m => m.fromUserId === fromUserId && m.toUserId === toUserId);
      if (myMatch) {
        myMatch.status = 'matched';
        myMatch.matchedAt = new Date().toISOString();
      } else {
        matches.push({ id: Date.now().toString(), fromUserId, toUserId, status: 'matched', compatibility, matchedAt: new Date().toISOString(), createdAt: new Date().toISOString() });
      }
      writeData(cpMatchesFile, matches);
      return res.json({ success: true, matched: true, compatibility });
    } else {
      mutualLike.status = 'like_low_compat';
      writeData(cpMatchesFile, matches);
      return res.json({ success: true, matched: false, compatibility, message: '默契度不够' });
    }
  }
  
  const existingMatch = matches.find(m => m.fromUserId === fromUserId && m.toUserId === toUserId);
  if (!existingMatch) {
    matches.push({ id: Date.now().toString(), fromUserId, toUserId, status: 'pending', compatibility: null, createdAt: new Date().toISOString() });
    writeData(cpMatchesFile, matches);
  }
  res.json({ success: true, matched: false });
});

app.post('/api/cp/match/accept', (req, res) => {
  const { userId, fromUserId } = req.body;
  if (!userId || !fromUserId) return res.status(400).json({ error: '缺少必要字段' });
  
  const matches = readData(cpMatchesFile);
  const match = matches.find(m => m.fromUserId === fromUserId && m.toUserId === userId && m.status === 'pending');
  if (!match) return res.status(404).json({ error: '没有待接受的匹配请求' });
  
  const compatibility = match.compatibility || 0;
  if (compatibility >= 60) {
    match.status = 'matched';
    match.matchedAt = new Date().toISOString();
    writeData(cpMatchesFile, matches);
    return res.json({ success: true, matched: true, compatibility });
  } else {
    match.status = 'rejected';
    return res.json({ success: false, message: '默契度不够，需要 >= 60%' });
  }
});

app.post('/api/cp/match/reject', (req, res) => {
  const { userId, fromUserId } = req.body;
  if (!userId || !fromUserId) return res.status(400).json({ error: '缺少必要字段' });
  
  const matches = readData(cpMatchesFile);
  const matchIndex = matches.findIndex(m => m.fromUserId === fromUserId && m.toUserId === userId && m.status === 'pending');
  if (matchIndex === -1) return res.status(404).json({ error: '没有待拒绝的匹配请求' });
  
  matches[matchIndex].status = 'rejected';
  writeData(cpMatchesFile, matches);
  res.json({ success: true });
});

app.get('/api/cp/match/pending', (req, res) => {
  const userId = req.query.userId;
  if (!userId) return res.status(400).json({ error: '缺少 userId 参数' });
  
  const matches = readData(cpMatchesFile);
  const pendingMatches = matches.filter(m => m.toUserId === userId && m.status === 'pending');
  const cpUsers = readData(cpUsersFile);
  const pendingWithUserInfo = pendingMatches.map(m => {
    const fromUser = cpUsers.find(u => u.id === m.fromUserId);
    return { ...m, fromUser: fromUser ? { id: fromUser.id, nickname: fromUser.nickname, avatar: fromUser.avatar, gender: fromUser.gender } : null };
  });
  res.json(pendingWithUserInfo);
});

app.get('/api/cp/match/list', (req, res) => {
  const userId = req.query.userId;
  if (!userId) return res.status(400).json({ error: '缺少 userId 参数' });
  
  const matches = readData(cpMatchesFile);
  const matchedMatches = matches.filter(m => (m.fromUserId === userId || m.toUserId === userId) && m.status === 'matched');
  const cpUsers = readData(cpUsersFile);
  const matchedWithUserInfo = matchedMatches.map(m => {
    const otherUserId = m.fromUserId === userId ? m.toUserId : m.fromUserId;
    const otherUser = cpUsers.find(u => u.id === otherUserId);
    return { ...m, otherUser: otherUser ? { id: otherUser.id, nickname: otherUser.nickname, avatar: otherUser.avatar, gender: otherUser.gender } : null };
  });
  res.json(matchedWithUserInfo);
});

// ==================== CP 默契测试 API ====================

app.get('/api/cp/test/questions', (req, res) => {
  res.json(TEST_QUESTIONS);
});

app.post('/api/cp/test/start', (req, res) => {
  const { userId1, userId2 } = req.body;
  if (!userId1 || !userId2) return res.status(400).json({ error: '缺少必要字段（userId1, userId2）' });
  
  const tests = readData(cpTestsFile);
  const existingTest = tests.find(t => ((t.userId1 === userId1 && t.userId2 === userId2) || (t.userId1 === userId2 && t.userId2 === userId1)) && t.status === 'in_progress');
  if (existingTest) return res.json({ success: true, test: existingTest, questions: TEST_QUESTIONS });
  
  const newTest = { id: Date.now().toString(), userId1, userId2, answers1: [], answers2: [], compatibility: null, status: 'in_progress', startedAt: new Date().toISOString(), completedAt: null };
  tests.push(newTest);
  writeData(cpTestsFile, tests);
  res.json({ success: true, test: newTest, questions: TEST_QUESTIONS });
});

app.post('/api/cp/test/submit', (req, res) => {
  const { testId, userId, answers } = req.body;
  if (!testId || !userId || !answers) return res.status(400).json({ error: '缺少必要字段' });
  
  const tests = readData(cpTestsFile);
  const testIndex = tests.findIndex(t => t.id === testId);
  if (testIndex === -1) return res.status(404).json({ error: '测试不存在' });
  
  const test = tests[testIndex];
  if (test.userId1 === userId) {
    test.answers1 = answers;
  } else if (test.userId2 === userId) {
    test.answers2 = answers;
  } else {
    return res.status(403).json({ error: '无效的用户ID' });
  }
  
  if (test.answers1.length === 5 && test.answers2.length === 5) {
    test.compatibility = calculateCompatibility(test.answers1, test.answers2);
    test.status = 'completed';
    test.completedAt = new Date().toISOString();
    
    const matches = readData(cpMatchesFile);
    const matchIndex = matches.findIndex(m => ((m.fromUserId === test.userId1 && m.toUserId === test.userId2) || (m.fromUserId === test.userId2 && m.toUserId === test.userId1)) && m.status === 'pending');
    if (matchIndex !== -1) {
      matches[matchIndex].compatibility = test.compatibility;
      if (test.compatibility >= 60) {
        matches[matchIndex].status = 'matched';
        matches[matchIndex].matchedAt = new Date().toISOString();
      }
      writeData(cpMatchesFile, matches);
    }
  }
  
  writeData(cpTestsFile, tests);
  res.json({ success: true, test, compatibility: test.compatibility, isCompleted: test.answers1.length === 5 && test.answers2.length === 5 });
});

app.get('/api/cp/test/result/:id', (req, res) => {
  const tests = readData(cpTestsFile);
  const test = tests.find(t => t.id === req.params.id);
  if (!test) return res.status(404).json({ error: '测试不存在' });
  res.json(test);
});

app.get('/api/cp/test/list', (req, res) => {
  const userId = req.query.userId;
  if (!userId) return res.status(400).json({ error: '缺少 userId 参数' });
  const tests = readData(cpTestsFile);
  res.json(tests.filter(t => t.userId1 === userId || t.userId2 === userId));
});

// ==================== CP 聊天 API ====================

app.post('/api/cp/chat/send', (req, res) => {
  const { senderId, receiverId, content } = req.body;
  if (!senderId || !receiverId || !content) return res.status(400).json({ error: '缺少必要字段' });
  
  const matches = readData(cpMatchesFile);
  const isMatched = matches.find(m => ((m.fromUserId === senderId && m.toUserId === receiverId) || (m.fromUserId === receiverId && m.toUserId === senderId)) && m.status === 'matched');
  if (!isMatched) return res.status(403).json({ error: '只有匹配成功的用户才能聊天' });
  
  const messages = readData(cpMessagesFile);
  const newMessage = { id: Date.now().toString(), senderId, receiverId, content, createdAt: new Date().toISOString() };
  messages.push(newMessage);
  writeData(cpMessagesFile, messages);
  res.json({ success: true, message: newMessage });
});

app.get('/api/cp/chat/history/:userId', (req, res) => {
  const currentUserId = req.params.userId;
  const otherUserId = req.query.otherUserId;
  if (!otherUserId) return res.status(400).json({ error: '缺少 otherUserId 参数' });
  
  const messages = readData(cpMessagesFile);
  const history = messages.filter(m => (m.senderId === currentUserId && m.receiverId === otherUserId) || (m.senderId === otherUserId && m.receiverId === currentUserId)).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  res.json(history);
});

// ==================== CP 动态 API ====================

app.post('/api/cp/posts', (req, res) => {
  const { userId, content, images } = req.body;
  if (!userId || !content) return res.status(400).json({ error: '缺少必要字段（userId, content）' });
  
  const cpUsers = readData(cpUsersFile);
  const user = cpUsers.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  
  const posts = readData(cpPostsFile);
  const newPost = { id: Date.now().toString(), userId, author: user.nickname, authorAvatar: user.avatar, content, images: images || [], likes: 0, likedBy: [], comments: 0, createdAt: new Date().toISOString() };
  posts.unshift(newPost);
  writeData(cpPostsFile, posts);
  res.json({ success: true, post: newPost });
});

app.get('/api/cp/posts', (req, res) => {
  const limit = parseInt(req.query.limit) || 20;
  const offset = parseInt(req.query.offset) || 0;
  const posts = readData(cpPostsFile);
  res.json(posts.slice(offset, offset + limit));
});

app.post('/api/cp/posts/:id/like', (req, res) => {
  const { userId } = req.body;
  const posts = readData(cpPostsFile);
  const postIndex = posts.findIndex(p => p.id === req.params.id);
  if (postIndex === -1) return res.status(404).json({ error: '动态不存在' });
  
  const post = posts[postIndex];
  if (post.likedBy && post.likedBy.includes(userId)) return res.status(400).json({ error: '已经点赞过了' });
  
  post.likes = (post.likes || 0) + 1;
  if (!post.likedBy) post.likedBy = [];
  post.likedBy.push(userId);
  writeData(cpPostsFile, posts);
  res.json({ success: true, likes: post.likes });
});

app.post('/api/cp/posts/:id/unlike', (req, res) => {
  const { userId } = req.body;
  const posts = readData(cpPostsFile);
  const postIndex = posts.findIndex(p => p.id === req.params.id);
  if (postIndex === -1) return res.status(404).json({ error: '动态不存在' });
  
  const post = posts[postIndex];
  if (!post.likedBy || !post.likedBy.includes(userId)) return res.status(400).json({ error: '还没有点赞' });
  
  post.likes = Math.max(0, (post.likes || 1) - 1);
  post.likedBy = post.likedBy.filter(id => id !== userId);
  writeData(cpPostsFile, posts);
  res.json({ success: true, likes: post.likes });
});

// ==================== 视频 API（保留兼容）====================

app.get('/api/videos', (req, res) => { res.json(readData(videosFile)); });

app.post('/api/videos', (req, res) => {
  const { userId, title, description, cover } = req.body;
  if (!userId || !title) return res.status(400).json({ error: '缺少必要字段' });
  const users = readData(usersFile);
  const user = users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  
  const videos = readData(videosFile);
  const newVideo = { id: Date.now().toString(), userId, author: user.nickname, title, description: description || '', cover: cover || 'https://picsum.photos/400/600?random=' + Math.random(), likes: 0, comments: 0, views: 0, createdAt: new Date().toISOString() };
  videos.push(newVideo);
  writeData(videosFile, videos);
  res.json({ success: true, video: newVideo });
});

app.post('/api/videos/:id/like', (req, res) => {
  const videos = readData(videosFile);
  const video = videos.find(v => v.id === req.params.id);
  if (!video) return res.status(404).json({ error: '视频不存在' });
  video.likes += 1;
  writeData(videosFile, videos);
  res.json({ success: true, likes: video.likes });
});

// ==================== 直播 API（保留兼容）====================

app.get('/api/lives', (req, res) => { res.json(readData(livesFile)); });

app.post('/api/lives', (req, res) => {
  const { userId, title, cover } = req.body;
  if (!userId || !title) return res.status(400).json({ error: '缺少必要字段' });
  const users = readData(usersFile);
  const user = users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  
  const lives = readData(livesFile);
  const newLive = { id: Date.now().toString(), userId, author: user.nickname, title, cover: cover || 'https://picsum.photos/400/300?random=' + Math.random(), viewers: 0, status: 'live', createdAt: new Date().toISOString() };
  lives.push(newLive);
  writeData(livesFile, lives);
  res.json({ success: true, live: newLive });
});

// ==================== 消息 API（保留兼容）====================

app.get('/api/messages/:userId', (req, res) => {
  const messages = readData(messagesFile);
  res.json(messages.filter(m => m.recipientId === req.params.userId));
});

app.post('/api/messages', (req, res) => {
  const { senderId, recipientId, content } = req.body;
  if (!senderId || !recipientId || !content) return res.status(400).json({ error: '缺少必要字段' });
  
  const messages = readData(messagesFile);
  const newMessage = { id: Date.now().toString(), senderId, recipientId, content, createdAt: new Date().toISOString() };
  messages.push(newMessage);
  writeData(messagesFile, messages);
  res.json({ success: true, message: newMessage });
});

// ==================== 健康检查 ====================

app.get('/api/health', (req, res) => { res.json({ status: 'ok', message: '私语后端服务运行中' }); });

// 启动服务器
app.listen(PORT, '0.0.0.0', () => {
  console.log('🚀 私语后端服务运行在 http://0.0.0.0:' + PORT);
  console.log('📊 API 文档：');
  console.log('   === 原有 API（兼容斯木）===');
  console.log('   POST   /api/auth/register - 注册（支持 app 字段）');
  console.log('   POST   /api/auth/login - 登录');
  console.log('   GET    /api/users/:id - 获取用户信息');
  console.log('   GET    /api/videos - 获取视频列表');
  console.log('   POST   /api/videos - 上传视频');
  console.log('   GET    /api/lives - 获取直播列表');
  console.log('   POST   /api/lives - 开启直播');
  console.log('   GET    /api/messages/:userId - 获取消息');
  console.log('   POST   /api/messages - 发送消息');
  console.log('   === CP 用户 API ===');
  console.log('   POST   /api/cp/auth/register - CP 用户注册');
  console.log('   POST   /api/cp/auth/login - CP 用户登录');
  console.log('   GET    /api/cp/users - 获取用户列表');
  console.log('   GET    /api/cp/users/:id - 获取用户详情');
  console.log('   PUT    /api/cp/users/:id - 更新用户资料');
  console.log('   === CP 匹配 API ===');
  console.log('   POST   /api/cp/match - 发起匹配（喜欢/跳过）');
  console.log('   POST   /api/cp/match/accept - 接受匹配');
  console.log('   POST   /api/cp/match/reject - 拒绝匹配');
  console.log('   GET    /api/cp/match/pending - 获取待处理匹配');
  console.log('   GET    /api/cp/match/list - 获取已匹配列表');
  console.log('   === CP 默契测试 API ===');
  console.log('   GET    /api/cp/test/questions - 获取测试题目');
  console.log('   POST   /api/cp/test/start - 开始测试');
  console.log('   POST   /api/cp/test/submit - 提交答案');
  console.log('   GET    /api/cp/test/result/:id - 获取结果');
  console.log('   GET    /api/cp/test/list - 获取测试列表');
  console.log('   === CP 聊天 API ===');
  console.log('   POST   /api/cp/chat/send - 发送消息');
  console.log('   GET    /api/cp/chat/history/:userId - 获取聊天记录');
  console.log('   === CP 动态 API ===');
  console.log('   POST   /api/cp/posts - 发布动态');
  console.log('   GET    /api/cp/posts - 获取动态列表');
  console.log('   POST   /api/cp/posts/:id/like - 点赞动态');
  console.log('   POST   /api/cp/posts/:id/unlike - 取消点赞');
});
