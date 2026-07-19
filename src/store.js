const fs = require('fs');
const path = require('path');

class StudyStore {
  constructor(userDataPath) {
    this.path = path.join(userDataPath, 'study_data.json');
    this.data = this.load();
  }

  load() {
    if (fs.existsSync(this.path)) {
      try {
        return JSON.parse(fs.readFileSync(this.path, 'utf8'));
      } catch (err) {
        console.error("Fejl ved læsning af JSON.", err);
      }
    }
    return {
      subjects: [
        { id: '1', name: 'Human-Computer Interaction' },
        { id: '2', name: 'Software Engineering and Architecture' },
        { id: '3', name: 'Introduktion til sandsynlighedsteori og statistik' }
      ],
      sessions: [],
      activeTimer: null
    };
  }

  save() {
    fs.writeFileSync(this.path, JSON.stringify(this.data, null, 2));
  }

  getState() { return this.data; }
  getSubjects() { return this.data.subjects; }
  getActiveTimer() { return this.data.activeTimer; }

  getWeekNumber(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  getWeeklyStats() {
    const totals = {};
    const weeks = {};
    this.data.subjects.forEach(s => totals[s.id] = 0);

    this.data.sessions.forEach(session => {
      const start = new Date(session.startTime);
      const weekLabel = `Uge ${this.getWeekNumber(start)}, ${start.getFullYear()}`;

      if (!weeks[weekLabel]) {
        weeks[weekLabel] = {};
        this.data.subjects.forEach(s => weeks[weekLabel][s.id] = 0);
      }

      weeks[weekLabel][session.subjectId] += session.duration;
      if (totals[session.subjectId] !== undefined) {
        totals[session.subjectId] += session.duration;
      }
    });
    return { weeks, subjects: this.data.subjects, totals };
  }

  getTodayStats() {
    const today = new Date().toDateString();
    const todayTotals = {};
    this.data.subjects.forEach(s => todayTotals[s.id] = 0);

    this.data.sessions.forEach(s => {
      if (new Date(s.startTime).toDateString() === today) {
        if (todayTotals[s.subjectId] !== undefined) {
          todayTotals[s.subjectId] += s.duration;
        }
      }
    });
    return todayTotals;
  }

  stopActiveTimer() {
    if (!this.data.activeTimer) return;
    const start = new Date(this.data.activeTimer.startTime);
    const end = new Date();
    const duration = Math.floor((end - start) / 1000);

    if (duration > 0) {
      this.data.sessions.push({
        id: Date.now().toString(),
        subjectId: this.data.activeTimer.subjectId,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        duration: duration,
        tag: this.data.activeTimer.tag || 'Generelt' // NYT: Gemmer tagget
      });
    }
    this.data.activeTimer = null;
    this.save();
  }

  // NYT: Modtager nu et tag
  toggleTimer(subjectId, tag = 'Generelt') {
    if (this.data.activeTimer && this.data.activeTimer.subjectId === subjectId) {
      this.stopActiveTimer();
    } else {
      this.stopActiveTimer();
      this.data.activeTimer = { 
          subjectId: subjectId, 
          startTime: new Date().toISOString(),
          tag: tag 
      };
      this.save();
    }
    return this.getState();
  }

  // NYT: Modtager nu et tag ved opdatering
  updateSession(sessionId, newDurationSeconds, newTag) {
    const session = this.data.sessions.find(s => s.id === sessionId);
    if (session) {
      session.duration = newDurationSeconds;
      if (newTag) session.tag = newTag; 
      const start = new Date(session.startTime);
      session.endTime = new Date(start.getTime() + newDurationSeconds * 1000).toISOString();
      this.save();
    }
    return this.getState();
  }

  // NYT: Trækker inaktiv tid fra den aktive timer ved at rykke starttidspunktet frem
  deductIdleTime(seconds) {
    if (!this.data.activeTimer || !seconds) return;
    const start = new Date(this.data.activeTimer.startTime);
    const adjustedStart = new Date(start.getTime() + seconds * 1000);
    this.data.activeTimer.startTime = adjustedStart.toISOString();
    this.save();
  }

  deleteSession(sessionId) {
    this.data.sessions = this.data.sessions.filter(s => s.id !== sessionId);
    this.save();
    return this.getState();
  }
}

module.exports = { StudyStore };