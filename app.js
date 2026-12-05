/* app.js - hash router, practice and test modes, progress stored in this browser (localStorage) */
(function () {
    'use strict';
    const KEY = 'lang-progress.v2', OLD_KEY = 'lang-progress.v1';
    const app = document.getElementById('app');

    /* ---------- storage layer (swap this object for a real backend later) ---------- */
    const Store = {
        read() {
            try {
                const raw = localStorage.getItem(KEY);
                if (raw) return normalize(JSON.parse(raw));
                const old = JSON.parse(localStorage.getItem(OLD_KEY) || 'null');
                return normalize(old ? { lessons: pickOld(old), quiz: old.quiz } : {});
            } catch (e) { return normalize({}); }
        },
        write(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* private mode */ } },
    };
    function pickOld(old) {
        const o = {};
        lessons.forEach((l) => { if (old[l.id] && old[l.id].done) o[l.id] = { done: true, score: +old[l.id].score || 0, best: +old[l.id].score || 0 }; });
        return o;
    }
    function num(x) { x = Number(x); return isFinite(x) && x >= 0 ? Math.min(Math.floor(x), 100000) : 0; }
    function normalize(p) {
        p = p && typeof p === 'object' ? p : {};
        const out = { profile: { name: '' }, lessons: {}, quiz: null, tests: {}, answers: {}, days: [], fixed: num(p.fixed) };
        if (p.profile && typeof p.profile.name === 'string') out.profile.name = p.profile.name.slice(0, 30);
        lessons.forEach((l) => {
            const s = p.lessons && p.lessons[l.id];
            if (s && s.done) out.lessons[l.id] = { done: true, score: Math.min(num(s.score), l.steps.length), best: Math.min(num(s.best || s.score), l.steps.length) };
            const t = p.tests && p.tests['lesson-' + l.number];
            if (t) out.tests['lesson-' + l.number] = { best: Math.min(num(t.best), l.steps.length), last: Math.min(num(t.last), l.steps.length) };
        });
        if (p.quiz && p.quiz.done !== false) out.quiz = { score: Math.min(num(p.quiz.score), quiz.length), best: Math.min(num(p.quiz.best || p.quiz.score), quiz.length) };
        if (p.tests && p.tests.mixed) out.tests.mixed = { best: Math.min(num(p.tests.mixed.best), MIXED_N), last: Math.min(num(p.tests.mixed.last), MIXED_N) };
        const valid = new Set(allItems().map((i) => i.key));
        Object.keys(p.answers || {}).forEach((k) => {
            const a = p.answers[k];
            if (valid.has(k) && a) out.answers[k] = { r: num(a.r), w: num(a.w), miss: a.miss !== undefined ? !!a.miss : a.last === false, ok2: Math.min(num(a.ok2), 2) };
        });
        (Array.isArray(p.days) ? p.days : []).forEach((d) => { if (/^\d{4}-\d{2}-\d{2}$/.test(d) && out.days.indexOf(d) < 0) out.days.push(d); });
        out.days = out.days.sort().slice(-120);
        return out;
    }
    let P = Store.read();
    function save() { const c = window.LangCloud; if (c && c.state() !== 'in') return; Store.write(P); if (c) c.push(); }
    function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function markDay() { const t = today(); if (P.days.indexOf(t) < 0) P.days.push(t); }

    /* ---------- items ---------- */
    const MIXED_N = 12;
    function allItems() {
        const out = [];
        lessons.forEach((l) => l.steps.forEach((s, i) => out.push(Object.assign({}, s, { key: 'L' + l.number + 'S' + (i + 1), tag: l.title, lesson: l.number }))));
        quiz.forEach((q, i) => out.push({ scene: q.q, choices: q.choices, correct: q.correct, explain: q.explain, key: 'Q' + (i + 1), tag: 'المراجعة', lesson: 0 }));
        return out;
    }
    const ITEMS = allItems();
    const byKey = {}; ITEMS.forEach((i) => { byKey[i.key] = i; });
    function arNum(n) { return String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]); }
    function lessonSteps(l) { return ITEMS.filter((i) => i.lesson === l.number); }
    function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

    function recordAnswer(step, ok) {
        if (!step.key) return;
        const a = P.answers[step.key] || { r: 0, w: 0, miss: false, ok2: 0 };
        if (ok) { a.r++; if (a.miss) { a.ok2++; if (a.ok2 >= 2) { a.miss = false; a.ok2 = 0; P.fixed++; } } }
        else { a.w++; a.miss = true; a.ok2 = 0; }
        P.answers[step.key] = a;
        markDay(); save();
    }
    function stats() {
        let r = 0, w = 0, miss = [];
        Object.keys(P.answers).forEach((k) => { r += P.answers[k].r; w += P.answers[k].w; if (P.answers[k].miss) miss.push(k); });
        return {
            done: lessons.filter((l) => P.lessons[l.id]).length,
            acc: r + w ? Math.round((r / (r + w)) * 100) : null,
            answered: r + w, right: r, fixed: P.fixed, days: P.days.length, miss: miss,
        };
    }

    /* ---------- dom helpers ---------- */
    function el(tag, cls, text) {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined && text !== null) n.textContent = text;
        return n;
    }
    function add(parent) { for (let i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
    function link(text, href, cls) { const a = el('a', cls, text); a.href = href; return a; }
    function btn(text, cls, fn) { const b = el('button', 'btn ' + (cls || 'secondary'), text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
    function enSpan(text, cls) { const s = el('span', 'en' + (cls ? ' ' + cls : ''), text); s.dir = 'ltr'; s.lang = 'en'; return s; }
    function mixedEl(tag, cls, text) {
        const n = el(tag, cls); const re = /"[A-Za-z][^"]*"|[A-Za-z][A-Za-z0-9'\u2019,.!?_\-]*(?: [A-Za-z0-9'\u2019,.!?_\-]+)*/g;
        text = String(text); let last = 0, m;
        while ((m = re.exec(text))) { if (m.index > last) n.appendChild(document.createTextNode(text.slice(last, m.index))); n.appendChild(enSpan(m[0])); last = m.index + m[0].length; }
        if (last < text.length) n.appendChild(document.createTextNode(text.slice(last)));
        return n;
    }
    /* ---------- listening: recorded clips first, browser voice as fallback ---------- */
    const AUDIO_MAP = {"Here you are.": "f51fb7f4ea", "I'm flying to Dubai.": "fba9985f9f", "Just this one.": "718ebe2a11", "Boarding pass": "c16dd8a6f9", "Where is the gate?": "d246e3416f", "Good morning! Can I see your passport, please?": "efa4542edb", "Where are you flying to today?": "42c7a293e0", "Do you have any bags to check?": "0a029eba3c", "Here is your boarding pass. Have a nice flight!": "42010ee318", "Have a nice flight!": "e22cf20cba", "I have a reservation.": "791e012b07", "It's under Ahmed.": "64ac694d24", "A wake-up call": "5434ec2f38", "Enjoy your stay!": "ccbbcb66dc", "What time is breakfast?": "d0f534c5da", "Good evening. How can I help you?": "73744ce093", "What's the name, please?": "9240b3b5da", "It's under Ahmed Ali.": "e212f99cc3", "Would you like a wake-up call?": "108b9d8b60", "Breakfast is from 7 to 10. Enjoy your stay!": "45ae85c234", "I'd like": "d2acfb6cf2", "Just water, please.": "4cc32c556c", "That's all.": "c2c9dd9038", "Can I have the bill, please?": "f04323cc8a", "Delicious": "f3351eb697", "Are you ready to order?": "3f3a6b3e04", "I'd like the grilled chicken, please.": "2884c7c38c", "Anything to drink?": "6301001776", "Would you like anything else?": "47315e2bd6", "That's all, thank you.": "0a2d6aa6ca", "Was everything okay?": "0fe6afa89a", "Tell me about yourself.": "27fde5f9e6", "Experience": "5b5aafe6b9", "Strengths": "739a7c874a", "Working hours": "85fd412e40", "I work well with people.": "a06ee9cad1", "I'm an engineer with three years of experience.": "e703849b1e", "Why do you want this job?": "4b99b0cdf5", "I want to grow and learn.": "4762eeecf7", "What are your strengths?": "e966f1207c", "Do you have any questions for us?": "13fb390e5c", "What are the working hours?": "aa5cd2023f", "I have a headache.": "1043137d27", "Fever": "51a83e36ed", "For two days.": "9e41447f19", "I'm allergic to": "e4f972a3ef", "Twice a day": "2eae34aa15", "What seems to be the problem?": "86a71485c8", "I have a headache and a fever.": "a3d92f94fb", "How long have you felt like this?": "d77b1936e5", "Are you allergic to any medicine?": "ba6e10a2c3", "I'm not allergic to anything.": "44402c6209", "Take this medicine twice a day and rest.": "07bee5d908", "I'm looking for": "d3d15e23aa", "What size?": "2f13b9feeb", "How much is it?": "c098beb15f", "Discount": "b524936d7a", "A bag, please.": "9eb9067191", "Can I help you find something?": "3d791b1584", "I'm looking for a shirt.": "c9f4818524", "What size are you?": "353f496063", "Medium, please.": "9ce49160ac", "It's 200 pounds.": "dbcb2b0966", "Can you give me a discount?": "c77de4e50c", "Would you like a bag?": "9d9cfae3a8", "Yes, please.": "202482320f"};
    Object.assign(AUDIO_MAP, {"I'm ready for the trip.": "4845d65797", "Where are you going?": "4a587acda0", "What does this mean?": "5fb6514196", "I agree with you.": "34c7ad2197", "Where can I leave my luggage?": "6c1746d994", "Can you give me some information?": "a003e58e36", "I missed the train.": "9d7378e39e", "It depends on the traffic.": "6b9466b8a6", "I'm allergic to nuts.": "fb091b0c51"});
    Object.assign(AUDIO_MAP, {"Hi! Do you need help?": "6261da455f", "Where is the metro station?": "edd0ab5244", "Go straight, then turn left at the bank.": "c75152c515", "Could you say that again, please?": "8edfd3281a", "You can walk there, or you can take a taxi.": "b22b8593f3", "Is it far from here?": "be50ee3723", "It's about ten minutes on foot. It's next to the pharmacy.": "601b83601e", "Thanks a lot. You have been very helpful!": "7092658c65", "Excuse me.": "471adfc108", "Turn left at the bank.": "27e6dfcc46", "Hello, City Dental Clinic. How can I help you?": "998cc4a392", "I'd like to make an appointment.": "b486a14c8b", "Of course. What day works for you?": "78d85e71d9", "Tuesday morning, if possible.": "69b77eb077", "I'm sorry, we're fully booked on Tuesday. Is Wednesday okay?": "95820722a7", "Wednesday is fine, thank you.": "9099e2a2c5", "One moment, please. I'll check the calendar.": "9fcb87343c", "No problem, I'll hold.": "cc15719609", "Can I speak to Dr. Brown, please?": "ebdd6b4b1f", "Are you looking for anything in particular?": "340a516d19", "Where can I find rice?": "722bf3cecd", "How much would you like?": "24e52ab1d3", "A kilo of tomatoes, please.": "5ce36d7ee0", "That's eighty-five pounds. Cash or card?": "aad22b367a", "Card, please.": "8c1cb78ab4", "Here's your change. Have a nice day!": "46f5be561e", "Thanks, you too!": "74cfa7ad85", "Cash or card?": "d5bd4bff68", "Hi, I'm Tom. Nice to meet you.": "f4e01d195d", "Nice to meet you too.": "83d7668448", "Where are you from?": "7bc5e7f6b5", "I'm from Egypt.": "0d8176934a", "What do you do?": "ace1084b55", "I work in a bank.": "ad09191949", "It was nice talking to you. See you tomorrow!": "644e641d52", "See you! Take care.": "b79df85ac1", "How about you?": "38994793f8"});
    Object.assign(AUDIO_MAP, {"Hello! Where to?": "0a73f14d7f", "To the airport, please.": "c890146ecd", "Are you in a hurry?": "d7495bf146", "I'm in a hurry.": "e18b3d0b71", "We are almost there. Where should I stop?": "6deed15fde", "Here is fine, thank you.": "a2ccd7fdc2", "That's two hundred pounds.": "499ef09635", "Keep the change.": "427f0c2b8d"});
    Object.assign(AUDIO_MAP, {"Hi! How can I help you?": "7bea5480a9", "I'd like something for a headache, please.": "14baa9ff17", "Are you taking any other medicine?": "4e7e21ca61", "I'm not taking anything else.": "5315fa9490", "Take one tablet twice a day, after meals.": "0e8d2b3984", "Twice a day, after meals.": "7cb01168ea", "That's forty-five pounds.": "cb76c200d4", "Can I pay by card?": "164caa75f6", "Do you have anything for a cold?": "cd2f896e2f"});
    Object.assign(AUDIO_MAP, {"Good morning. Where would you like to go?": "bc268761b5", "A ticket to Alexandria, please.": "a762f0ba0c", "One way or return?": "2f3c0adf72", "A return ticket, please.": "fd9ed158af", "Your train leaves at nine thirty.": "f689824683", "Which platform is it?": "c42723a219", "Can I help you?": "a9e5aa3c53", "Is this the train to Alexandria?": "98f3bcf4dd", "What time does it leave?": "4ac0256685"});
    Object.assign(AUDIO_MAP, {"Hello. How can I help you?": "c51e0a0de8", "I'd like to send this package to Cairo.": "fe7d0cfd8e", "Would you like regular or express delivery?": "59e06ddc92", "Express, please.": "459516ee1c", "That will be sixty pounds.": "a0a3afacfe", "How long will it take?": "5c96498eff", "It will arrive in two days. Anything else?": "542af8c9b5", "Can I get a receipt, please?": "53ba284de7", "Where can I buy stamps?": "5e3a892e9e"});
    Object.assign(AUDIO_MAP, {"Hi. What are you looking for?": "395387eeaf", "I'm looking for a phone charger.": "36a9fecea6", "This one is very good.": "ffaa5ab4fb", "How much is it?": "c098beb15f", "It is two hundred pounds.": "9388f632ad", "Does it come with a warranty?": "8ebc0f21eb", "Yes, it has a one year warranty. Would you like it?": "ffcbbaf51b", "Yes, I'll take it.": "0dee7dfe41", "Do you have a phone case?": "c08b086f34"});
    Object.assign(AUDIO_MAP, {"Hello. Can I help you?": "e06fe09c39", "I'd like to borrow this book, please.": "97e9e87a7c", "Do you have a library card?": "21ed1e9ce6", "No, I don't. Can I get one?": "6c21e0038c", "All done. Here is your book.": "9fbb556bce", "When do I have to return it?": "6e71571dae", "Please bring it back in two weeks.": "9d76cdf935", "Can I renew it if I need more time?": "ed426183bb"});
    Object.assign(AUDIO_MAP, {"Welcome. What would you like today?": "3ee621496e", "I'd like a haircut, please.": "5594e9e6e3", "How short would you like it?": "5f6d4d1bcf", "Short on the sides, please.": "9d2cd29312", "All done. How does it look?": "0275435e27", "It looks great, thank you.": "55fba9c364", "Anything else?": "4689b4128b", "How much is it?": "c098beb15f"});
    Object.assign(AUDIO_MAP, {"Hi there. What can I get you?": "8ec0380b45", "Can I have a tea, please?": "ae80a85447", "Small, medium or large?": "11db3f08b5", "Medium, please.": "9ce49160ac", "That is thirty pounds. For here or to go?": "f8cce017e0", "For here, please.": "6ffb06933e", "Here you go. Enjoy!": "d4d3eecd83", "Do you have Wi-Fi?": "3c10ad1fe1"});
    Object.assign(AUDIO_MAP, {"Hi. Are you lost?": "86284892a4", "Where is room two oh four?": "3b695e2d9f", "Go up the stairs and turn left.": "919102c9c8", "Can you say that again, please?": "7383ef6390", "It is on the second floor.": "01755150a5", "What time does the lecture start?": "58d1d776a1", "It starts at ten. Good luck!": "7ffbd50d7a", "Thank you for your help.": "3a7d598b94"});
    Object.assign(AUDIO_MAP, {"Good morning!": "33e8886999", "Good morning! It's a beautiful day.": "cfe100e69c", "Yes, it is a little hot though.": "72c33d86cc", "Yes, it is very hot today.": "284f0eab3c", "I hope it cools down soon.": "f6be1fdf55", "Do you think it will rain tomorrow?": "59396f323e", "Well, I have to go. See you later!": "ea154035a2", "Nice talking to you. Have a good day!": "1218267eec"});
    Object.assign(AUDIO_MAP, {"Hi! Do you need anything?": "f81f711e94", "Yes, could you help me with this, please?": "79623fff3b", "Sure. What is the problem?": "1287bfc657", "The printer is not working.": "bd0038abd7", "Oh, the meeting is today.": "10e7d9fc28", "What time does the meeting start?": "c56ef0dc93", "It should work now.": "30ea88aae8", "Thank you so much. I really appreciate it.": "ad1bf94ebe"});
    Object.assign(AUDIO_MAP, {"Good morning. How can I help you?": "ec5e34c4f8", "I would like to open an account, please.": "8ccffd338b", "Sure. Do you have your ID with you?": "bd7c6d570f", "Yes, here is my ID.": "bc34e930b3", "Your account will be ready today.": "7437ff1ea5", "Will I get a bank card?": "4619f9dd94", "Everything is done. Is there anything else?": "f845fde608", "No, that is all. Thank you for your help.": "981857f376"});
    Object.assign(AUDIO_MAP, {"Hello, Fast Bites. Can I take your order?": "4e704f9d40", "Yes, I would like two chicken sandwiches, please.": "836f697824", "Sure. What is your address?": "be8093a7ea", "It is twelve Nile Street, apartment five.": "b1016847ce", "Your order is confirmed.": "5026344c4b", "It will arrive in about thirty minutes.": "3d05c4363a", "Thank you. I will pay in cash when it arrives.": "a7a071b68a"});
    Object.assign(AUDIO_MAP, {"Welcome to the museum. How many tickets?": "c7d12ca2fa", "Two tickets, please.": "48b0e3a347", "Here you are. Do you need an audio guide?": "0380a2683e", "No, thank you. Where is the main hall?": "d4de07938d", "The hall is on your left.": "f6a0020dba", "Excuse me, can I take photos here?": "76ab1d2e6c", "Yes, but please do not use a flash.": "ba1d476dc8", "Sure, thank you. What time does the museum close?": "db62911b31"});
    Object.assign(AUDIO_MAP, {"Hello, Home Repair. How can I help?": "a25dddd83e", "There is a leak in my kitchen.": "6e3d6ddda3", "I see. When did it start?": "67327e0a1b", "It started this morning.": "30e78a38ec", "We can send someone today.": "d96e789ebf", "Can he come this afternoon?": "33b6a583b9", "Yes, he will be there at four.": "cfc4d4cdf1", "Great, thank you. Please call me when he arrives.": "7cefa09680"});
    Object.assign(AUDIO_MAP, {"I would like to rent a car, please.": "e2d0d9ca59", "Sure. For how many days?": "815f2aef93", "For three days, please.": "a121cd3e1d", "We have small and large cars.": "aeb860b929", "Is insurance included?": "ae43acb178", "Here are the keys. Please return the car by Friday.": "fd5ab87553", "Thank you. I will return it on Friday.": "41aaafa970"});
    Object.assign(AUDIO_MAP, {"I want to return this shirt, please.": "95952be6c9", "Is there a problem with it?": "6a475fc45c", "Yes, it is too small for me.": "6eed06e8fe", "I see. We can exchange it.": "0dfb2ff68e", "Can I have a larger size, please?": "3cc1231d9d", "This one should fit you.": "4901aefb59", "Perfect. Can I try it on?": "3751120bb5"});
    Object.assign(AUDIO_MAP, {"Front desk. How can I help you?": "78f224417f", "The air conditioner in my room is not working.": "730b9bb64a", "I am sorry about that. What is your room number?": "c6159b61cc", "It is room two hundred and five.": "66b701c521", "We will send a technician.": "35e5923bfe", "How soon can he come?": "8e409c078a", "He will be there in ten minutes.": "b7281fc595", "Thank you. I will wait in the room.": "f035dc983b"});
    Object.assign(AUDIO_MAP, {"My suitcase did not arrive.": "c94d1f04c1", "I am sorry. What does it look like?": "2f4aa612c4", "It is a large black suitcase.": "ee5f562cfc", "We will search for it.": "04e126bfb6", "Can you call me when you find it?": "4be74e3b11", "We will deliver it to your hotel.": "30c38b573b", "That is great. Thank you very much.": "065ab2d605"});
    Object.assign(AUDIO_MAP, {"I would like to join the gym.": "c846a5052a", "We have a monthly plan and a yearly plan.": "fa72a50b99", "I would like the monthly plan, please.": "7d506a8754", "Please fill out this form.": "77d372cb75", "Can I see the gym first?": "28fe72c8fe", "Of course. Come with me.": "355e83eaad", "Thank you. What time do you open?": "717bbbc1f9"});
    Object.assign(AUDIO_MAP, {"Hello. Where would you like to go?": "59d41cfe13", "I would like a ticket to Alexandria, please.": "c09b806bdf", "One way or round trip?": "40c2b2a6c1", "Round trip, please.": "cbfb7f994c", "The bus leaves soon.": "57cd73d307", "Which gate does it leave from?": "2fd769a578", "It leaves from the gate on the left.": "21a31e0d19", "Thank you. Is there a restroom here?": "3d5c930a72"});
    Object.assign(AUDIO_MAP, {"Hi. Do you have time to talk?": "6c33d57bde", "Yes. When would you like to meet?": "2f20a12f9a", "Are you free tomorrow morning?": "1de504f537", "Yes, I am free in the morning.": "e46dc46e40", "Let us meet in my office.": "854f65d88e", "Sounds good. See you tomorrow.": "af34eed8c6", "Please bring your laptop.": "a473acb5d5", "Okay. I will bring it.": "9caf11a472"});
    Object.assign(AUDIO_MAP, {"Welcome. How can I help you?": "5fd47a5a76", "I would like to clean this jacket.": "bd0ebeb6cd", "Is there a stain on it?": "e18197e335", "Yes, there is a small stain here.": "b3c227c046", "It will be ready soon.": "93c974c08d", "Can I pick it up tomorrow?": "30bce35519", "Here is your receipt.": "db926e1448", "Thank you. Have a nice day.": "e75424df08"});
    Object.assign(AUDIO_MAP, {"Customer service. How can I help you?": "c78429dd4c", "My internet is not working.": "b46748f956", "I am sorry. Is the router turned on?": "0f776d8428", "Yes, it is turned on.": "67df027069", "Please turn it off and on again.": "40fd7f4464", "I did it, but it still does not work.": "509c3ed47e", "Thank you. When will he come?": "4fe807c593"});
    Object.assign(AUDIO_MAP, {"Hello. Are you looking for something?": "34be24e76a", "Yes, I am looking for an English book.": "5710edfc23", "Do you want a story or a textbook?": "a1a86a9757", "I would like a simple story, please.": "70c1707325", "Here is a good one.": "e99f1b1218", "Does it have pictures?": "96ba2ad914", "Yes, it does. Would you like to buy it?": "21af457a84", "Yes, I will take it.": "baf7b99ee0"});
    Object.assign(AUDIO_MAP, {"Hello. Do you need something?": "a5fcfc68a9", "Can I borrow your ladder, please?": "1de5ccdbf6", "Of course. What do you need it for?": "1aa6959d59", "I need to fix a light.": "06bbd0672f", "Please be careful.": "640e537326", "I will bring it back tomorrow.": "11163c2d0d", "No problem.": "be5b786677", "Thank you. You are very kind.": "147fb58960"});
    Object.assign(AUDIO_MAP, {"Hi! What are you doing today?": "61ce323b68", "I am free. Would you like to have lunch?": "c55dbe3a25", "Yes, I would love to. Where should we go?": "b06e503794", "Let us go to a restaurant near my house.": "f394613082", "That sounds great. When should we meet?": "c731868d94", "Let us meet at noon.": "139154f210", "Perfect. I will see you there.": "ce891a7414", "Great. See you soon.": "ae272c3d75"});
    Object.assign(AUDIO_MAP, {"Hello. Are you looking for a seat?": "98bcb2cb09", "Yes. Is this seat taken?": "9aacf943dd", "No, please sit down.": "1048d2f29a", "Thank you. Where are you going?": "df7ec8db80", "I am going to Alexandria. And you?": "1a71cf7fd7", "I am going to Cairo.": "118c0de45f", "It is a long trip. Would you like some water?": "bbd5925818", "Yes, please. That is very kind.": "7b5233b3dd"});
    Object.assign(AUDIO_MAP, {"Excuse me, where is the rice?": "b08ba34110", "It is in aisle three, on the left.": "389f406b8a", "Thank you. Do you have cooking oil?": "a9bc61d3a0", "Yes, it is next to the rice.": "a991db43e7", "Is there a bag for my shopping?": "9cef7c822a", "Yes, here you are. Anything else?": "70d232b558", "You are welcome. Have a nice day.": "5af54979f2"});
    Object.assign(AUDIO_MAP, {"Excuse me. The station is two streets ahead, on the right.": "192b872c23", "Sorry, I did not understand.": "13813636fa", "Of course. The station is two streets ahead.": "24082dddba", "Could you repeat that, please?": "3406176354", "Two streets ahead, on the right.": "353430935e", "Could you speak more slowly, please?": "9bf689e086", "Sure. Go straight, then turn right.": "362d8c5c51", "Now I understand. Thank you very much.": "6eed86600f"});
    Object.assign(AUDIO_MAP, {"Welcome. Please come in.": "9cac905949", "Thank you for inviting me.": "3e91fb90b4", "Would you like some tea?": "437a817355", "Yes, please. With a little sugar.": "e2c4bf5922", "Please, help yourself.": "773d74d00c", "The food is delicious.": "a282f61b23", "Thank you. Please have some more.": "a9d70eea1c", "I should go now. Thank you for everything.": "2c79eb2025", "You are always welcome.": "50a09df15e"});
    Object.assign(AUDIO_MAP, {"Nice to meet you. What do you do?": "7d85be9172", "I am a student at Cairo University.": "0c043264ff", "What are you studying?": "5bb1bde526", "I am studying computer science.": "b5116c141f", "I work as an engineer.": "61d465ed2d", "Do you like your work?": "7ef84b2b5d", "Yes, I like it very much. Good luck with your studies.": "fbef8bc25d", "Thank you. It was nice to meet you.": "5d89523ae5"});
    Object.assign(AUDIO_MAP, {"What do you do in your free time?": "86cbe77572", "I like to play football with my friends.": "c06e49186d", "That sounds fun. How often do you play?": "3b05fa9452", "I play every Friday.": "7347e5791e", "Would you like to join us this Friday?": "72065faa4f", "Yes, I would love to. What time?": "126896eb72", "We meet at five in the evening.": "01dbd72958", "Great. See you on Friday.": "ce4a21373b"});
    Object.assign(AUDIO_MAP, {"Hello. Who is calling, please?": "e1aada9e97", "Hello, this is Omar. Can I speak to Karim?": "a5d5713bbf", "I am sorry, he is not here right now.": "26c1610dc3", "Can I leave a message?": "bd614c0da9", "Of course. What is the message?": "4b156a75f8", "Please ask him to call me back.": "7d4c7186c8", "I will tell him. Goodbye.": "cd878762be", "Thank you. Goodbye.": "98c18132e1"});
    Object.assign(AUDIO_MAP, {"Good morning. May I see your passport and ticket?": "cde0db57d1", "Here you are. I would like a window seat.": "e76cabcd29", "Yes, I have one suitcase.": "e6c76419a9", "Here is your boarding pass. Your gate is number twelve.": "cd8950f866", "Thank you. What time does boarding start?": "eb83b51f40", "Boarding starts in forty minutes.": "bb3ade3d49"});
    Object.assign(AUDIO_MAP, {"Good morning. What would you like?": "6778285e0c", "I would like one kilo of oranges, please.": "9a8dc7d31a", "Here you are. Anything else?": "c68cf6f9ff", "Are these apples fresh?": "c06cdd7000", "Yes, they are very fresh. They came this morning.": "8dd6c461c4", "How much is it all together?": "0c04c07e41", "It is thirty pounds.": "21b305c464", "Here you are. Thank you.": "6a0a1396b0"});
    Object.assign(AUDIO_MAP, {"I would like to book a table for four.": "cd74ba726f", "For what time?": "c4824532bb", "For eight o'clock, please.": "43bea84d54", "May I have your name?": "eabe264c1a", "My name is Omar.": "8ff280e958", "Your table is ready for eight o'clock. We will see you tonight.": "f03c8c7f4c", "Thank you. See you tonight.": "b3578d3ca7"});
    Object.assign(AUDIO_MAP, {"Excuse me, I am lost. Do you speak English?": "d3e175060c", "Yes, a little. How can I help you?": "994dad85bf", "I am looking for the museum.": "b7edc4535c", "Go straight, then turn left at the corner.": "60fa5b0504", "No, it is about five minutes on foot.": "c4220a1763", "Thank you so much.": "6369bfb911", "You are welcome. Enjoy your visit.": "1a545bf132"});
    Object.assign(AUDIO_MAP, {"What time do you wake up?": "4c4f1cf748", "I wake up at six every morning.": "5df5f72490", "What do you do after that?": "06f1ab4817", "I have breakfast and go to work.": "01957b9746", "What time do you finish work?": "e7f580c42c", "I finish at four in the afternoon.": "c2f1495bd9", "What do you do in the evening?": "b569ebd669", "I study English for one hour.": "82ff1d83c3"});
    Object.assign(AUDIO_MAP, {"Can I have the Wi-Fi password, please?": "ea71837166", "Sure. Which network are you on?": "b0897fced2", "I am on the guest network.": "d01fd048e9", "Is everything working?": "23434e5952", "Yes, but my battery is low.": "f023f9f72b", "Do you need anything else?": "2a5cf22a50", "Is there a place to charge my phone?": "f9500ed17a"});
    Object.assign(AUDIO_MAP, {"What are your plans for the weekend?": "58df252568", "What time are you leaving?": "162b0e6706", "How are you getting there?": "c20f9000da", "When will you be back?": "36e3d02b7d", "I am going to visit my family.": "fa3800d9e6", "I am leaving on Friday after work.": "233133e5cb", "I am taking the train in the morning.": "6b05b80eba", "I will be back on Sunday night.": "48c1635d54"});
    Object.assign(AUDIO_MAP, {"Good morning. Please have a seat.": "f8d33f8e33", "Please tell me about yourself.": "12aa03d789", "Thank you. It is nice to meet you.": "675491c5fc", "I am an accountant with three years of experience.": "0dec783c31", "I want to learn and grow with your company.": "5f3f9edc11", "No, thank you. I hope to hear from you soon.": "98bc5d5002"});
    Object.assign(AUDIO_MAP, {"Yes, it is twenty minutes late.": "b02876621f", "It will arrive at ten fifteen.": "ef75a42928", "It is platform three.": "72b66282ac", "Is the train to Alexandria delayed?": "c4d35cefb0", "What time will it arrive?": "54e51afeb9", "Thank you. I will wait there.": "ca8bac44c9"});
    Object.assign(AUDIO_MAP, {"Welcome. Are you looking for something special?": "0bb708c9b2", "How about this wooden box?": "5690657e89", "It is thirty dollars.": "b58e93fe91", "I can do twenty-five.": "0330eb8bb0", "I am looking for a small gift for my friend.": "0897bf4c14", "It is beautiful. How much is it?": "78438c8075", "Is that your best price?": "b781884764", "That is fine. I will take it.": "db20317ae6"});
    Object.assign(AUDIO_MAP, {"Hello. I just moved into the apartment next to yours.": "6a4a375b9e", "Nice to meet you. How long have you lived here?": "06b37d4086", "Is it a quiet area?": "753441efb6", "Is there a grocery store nearby?": "bdca525610", "Welcome to the building. My name is Omar.": "6f6f3e9285", "I have lived here for five years.": "736900c900", "Yes, it is very quiet and safe.": "93cea4862f", "Yes, there is one on the corner.": "b3c584bc92"});
    Object.assign(AUDIO_MAP, {"Where are you now?": "621cabb486", "We can be there in thirty minutes.": "87ab7ae600", "Do you have a spare tire?": "d9c115e149", "I have a flat tire on the highway.": "3612c8af36", "I am near the Cairo exit.": "a7512d4fb1", "Thank you. Please hurry.": "26624fa293", "Yes, it is in the trunk.": "b2b3e08195"});
    Object.assign(AUDIO_MAP, {"What does it look like?": "692bfd0229", "Where did you lose it?": "fee8c289b8", "Please leave your phone number.": "c9bc4f3721", "I think I lost my wallet.": "582525943d", "It is small and brown.": "fea0ce2f16", "I think I lost it near the food court.": "1ee4061731", "Sure. Please call me if you find it.": "6042d74af1"});
    Object.assign(AUDIO_MAP, {"Guess what? I got a new job!": "5fac7db363", "I start next Sunday at a big company.": "27c9a86250", "I will be a software engineer.": "9a77f387de", "Thank you. Let us celebrate this weekend.": "320fa4429b", "Congratulations! I am so happy for you.": "d47163a311", "That is great news. What will you do there?": "b1f3585fc0", "You deserve it. You worked very hard.": "042d48d818", "Good idea. I would love to.": "0d1a288bcf"});
    Object.assign(AUDIO_MAP, {"Do you want them fresh or from yesterday?": "9d85148508", "That is fifteen pounds.": "c7ad350a01", "I would like six rolls, please.": "bb0160b941", "I want them fresh, please.": "94b884a9d9", "Yes, one loaf of brown bread.": "810f2bd85d", "Here you are. Keep the change.": "c036d1e032"});
    Object.assign(AUDIO_MAP, {"Hi there. Are you interested in a bike?": "8345be631f", "It is ten pounds per hour.": "f4969d17d2", "Yes, please. I will give it back when you return.": "fe3949be1d", "You can adjust it. Please bring it back in two hours.": "ea78d774bd", "Yes, I want to rent a bike for two hours.": "c745686ae2", "Do I need to leave an ID?": "3f4d470841", "Here is my ID. Is the seat comfortable?": "a75370bb2c", "Thank you. I will be back on time.": "349f8b4ec1"});
    Object.assign(AUDIO_MAP, {"Sure. Is it this button?": "dcea34b889", "Do you want the pyramids in the photo?": "a5a474f755", "I took three photos. Are they good?": "943dafd3f3", "Excuse me, can you take a photo of me?": "4a63382fd8", "Yes, just press the big button.": "57a3f1ce68", "Yes, please. I want them behind me.": "5b0b354f8b", "They are perfect. Thank you so much.": "89dd1f90d9"});
    Object.assign(AUDIO_MAP, {"Hi. Can I help you?": "e2f5743ea7", "It is half past four.": "926946ee9d", "Yes, it closes at six.": "3ede1bd963", "Today is the twentieth.": "677094a508", "Excuse me, what time is it?": "efc6ae7a54", "Thank you. Is the shop still open?": "4567760153", "Good. What is the date today?": "2194b3754a", "Thank you. I have to hurry.": "6e091abe7c"});
    Object.assign(AUDIO_MAP, {"Welcome. What would you like?": "585233ea56", "Small or large?": "b6e66515f0", "Here you go. Enjoy.": "64860fc16c", "Hello. I would like a mango juice, please.": "b3bcfc3964", "Large, please. How much is it?": "56b51b802a", "OK. Can I have it without sugar?": "ca4d49f9ad", "Thank you. It looks fresh.": "b32c2cbd24"});
    Object.assign(AUDIO_MAP, {"Hello. Is everything OK?": "0a05a9ff64", "Oh, I am sorry. I did not know.": "eed88715f4", "Should I turn it down?": "baa2b16f88", "Is this better?": "96b11bcc91", "Sorry to bother you. The noise is quite loud.": "d17b0b9ffd", "That is OK. I have to wake up early.": "e3b613a2bd", "Yes, please. Could you turn it down?": "09f604fb3e", "Yes, much better. Thank you very much.": "41ebf4b20c"});
    Object.assign(AUDIO_MAP, {"Good afternoon. How can I help you?": "7488aef792", "Is there a problem?": "d0c1a9c261", "He is doing well, but he forgets his homework.": "3d3aa534c3", "Please check his bag every evening.": "b7edbd62e2", "Good afternoon. I am here about my son.": "4a6b0c7202", "No, no problem. How is he doing in class?": "a95218f489", "I see. What can we do about it?": "c198bece6a", "Of course. Thank you for your time.": "fa90f7715b"});
    Object.assign(AUDIO_MAP, {"Hi. Are you looking for something?": "22ea034131", "Sure. Have you played football before?": "2e894ed810", "Great. Which team do you want to be on?": "406fcd9090", "Good game. Do you want to play again next week?": "fad0eb406b", "Hi. Can I join your game?": "e6970f3358", "Yes, I play every weekend.": "610a545959", "I do not mind. Any team is fine.": "e44798d77e", "Yes, I would love to. See you then.": "3942e9af00"});
    Object.assign(AUDIO_MAP, {"Excuse me. Do you speak English?": "eadda3583b", "I am looking for the museum. Is it far?": "474ac7ee09", "And then? Which way do I go?": "1b66b882b5", "Thank you so much. You are very kind.": "ef4a9a5283", "Yes, a little. How can I help?": "1edc7b4ca2", "No, it is close. Walk two streets.": "89c9a5c1f5", "Then turn right. You will see it.": "644dd00a45"});
    Object.assign(AUDIO_MAP, {"Welcome. How do you want it today?": "16275a40cc", "And the beard?": "5530569c27", "Is this OK for you?": "3f2ad5be4c", "It is eighty pounds in total.": "524bd89edb", "Just a little shorter on the sides, please.": "a660447118", "Please trim it a little. Not too short.": "9204c6307a", "Yes, it looks good. How much is it?": "8e1dbba08b"});
    Object.assign(AUDIO_MAP, {"Good morning. What do you have there?": "40409d5085", "I can clean it. Do you want it ironed too?": "1a8907a7c5", "It will be ready on Thursday afternoon.": "5adb59dcbf", "Of course. Here is your ticket.": "8e785a53ce", "Good morning. I have a shirt with a stain.": "92e12efa96", "Yes, please. When will it be ready?": "c70581f756", "Perfect. Can I pay when I pick it up?": "47cf545dfd", "Thank you. I will bring this ticket on Thursday.": "2c1379dbe9"});
    Object.assign(AUDIO_MAP, {"Good evening. What happened?": "44326011aa", "Is it only your flat, or the whole building?": "d8286aee59", "I will check the main switch. Please wait here.": "286b0d226b", "It is working again. Sorry for the trouble.": "f6a91365d3", "Good evening. The power is out in my flat.": "e4343d36d8", "I think it is the whole building.": "07415b41fa", "OK. How long will it take?": "ae5701cacd", "No problem. Thank you for your help.": "076093812d"});
    Object.assign(AUDIO_MAP, {"Next, please. How can I help you?": "47b3c99eb8", "It weighs two kilos. Do you want it express or normal?": "86fbb8af84", "About three days. It costs forty pounds.": "a376a1d976", "Sure. It is on your receipt.": "bda9ad4194", "I would like to send this parcel to Alexandria.": "b49a7a04b5", "Normal, please. How long will it take?": "d507d5088f", "That is fine. Can I get a tracking number?": "ff4196b00a", "Great. Thank you for your help.": "263f9f973e"});
    Object.assign(AUDIO_MAP, {"Welcome. Are you here to help?": "86fe69571a", "Thank you. What would you like to support?": "d9a70f5719", "We buy the supplies and give them to families.": "4e115ec40b", "Yes, and we will give you a receipt.": "b9aeb34125", "Yes, I would like to make a donation.": "8b6d8f1add", "I want to help children with school supplies.": "a8f633597e", "That sounds good. Can I donate by card?": "75f5a5df22", "Great. I hope it helps many children.": "c1c8b8a9e8"});
    Object.assign(AUDIO_MAP, {"Good afternoon. How much petrol do you need?": "d79d6e990f", "Do you want me to check the tyres too?": "7bfbaa2d2c", "The tyres are fine. That is two hundred pounds.": "a8af89d33c", "Here it is. Drive safely.": "7dada37111", "Please fill it up with regular petrol.": "6f6a0771d5", "Yes, please. Check the front ones first.": "e55ff53558", "Here you are. Can I have a receipt?": "e356066e63"});
    Object.assign(AUDIO_MAP, {"Hello. You look like you need a hand.": "f48850683e", "Where are you going with them?": "53bf0e56f8", "This one is heavy. What is inside?": "595df646b2", "Here is your platform. Have a safe trip.": "2337fe9125", "Yes, please. My bags are very heavy.": "ae67900aa1", "I am going to platform number four.": "2abfd563de", "It is full of books. Thank you for helping.": "2b39c1c203", "Thank you very much. You are very kind.": "ebf4b56819"});
    Object.assign(AUDIO_MAP, {"Do you like the rice? I made it myself.": "3104b5af71", "It is easy. First, I fry the onions.": "410bd9817b", "Then I add the rice and some water.": "0fad0e4816", "About twenty minutes on low heat.": "3a201a62fb", "It is delicious. Can you give me the recipe?": "1a3fb2c536", "And then? What do you add next?": "a73cf03803", "How long do you cook it?": "d187992285", "Thank you. I will try it this weekend.": "e50111136e"});
    Object.assign(AUDIO_MAP, {"Come in. Is it urgent?": "3024566646", "Of course. What can I do for you?": "a2ef08f542", "Is there a reason? We have a busy week.": "4e457c843b", "That is fine. Please send me an email.": "883f390048", "Not really. Do you have a minute?": "b8dbfa8b78", "I would like to take a day off next Monday.": "45c02e2cf9", "I have a family event. I will finish my work before.": "dfd11d0eb2", "Thank you very much. I will send it today.": "9664cd7b48"});
    Object.assign(AUDIO_MAP, {"Hello? Who is calling, please?": "148abced21", "I am sorry. He is in a meeting right now.": "f5aa1bfca1", "Probably in an hour. Do you want to leave a message?": "89bad94459", "Sure. Does he have your number?": "a63d9582f1", "Hello. This is Omar. Can I speak to Karim?": "4b41ae8d96", "That is OK. When will he be free?": "2604232e24", "Yes, please ask him to call me back.": "5efd45d111", "Yes, he does. Thank you for your help.": "e977d01fdd"});
    Object.assign(AUDIO_MAP, {"Good morning. Clinic reception. How can I help?": "7092f197b1", "Of course. What day is your appointment?": "72b5b544b1", "I can move it to Thursday. Is that possible?": "ca9a57036f", "Yes. I will book you at nine thirty.": "9928ea54e5", "Good morning. I need to change my appointment.": "79d960ae16", "It is on Tuesday at ten o'clock.": "f819ed418d", "Yes, Thursday is fine. Is the morning free?": "40fa42fb8c", "Perfect. Thank you for changing it.": "e1c750f0cc"});
    Object.assign(AUDIO_MAP, {"Hey. I have been waiting for twenty minutes.": "46cbc87af6", "It is OK. Did you try to call me?": "ff1a8b3023", "No problem. Let us order something to drink.": "d66cf5ad94", "Thank you. That is very kind of you.": "141e45d829", "I am so sorry. I am late because of the traffic.": "e0d78e2e56", "Yes, but my phone had no battery.": "b00f1077f7", "Good idea. This one is on me.": "923168c22e", "You are welcome. I will not be late again.": "99e594336e"});
    Object.assign(AUDIO_MAP, {"Into Egyptian pounds? Do you have your passport?": "74c9884ec8", "The rate is fifty. You will get five thousand pounds.": "37bdc16a2f", "No commission. Please count the money.": "e7cf588485", "I would like to change a hundred dollars.": "69b483ae8b", "Yes, here it is. What is the exchange rate today?": "1a192ecd2a", "OK. Is there any commission?": "dec58b1bb3", "It is correct. Thank you very much.": "e4eed377aa"});
    Object.assign(AUDIO_MAP, {"Welcome to my home. I am glad you could come.": "c8ae19fad4", "That is very kind. Please sit down and make yourself comfortable.": "45d1ef17d5", "Please help yourself. Would you like some more?": "93ff176789", "Must you go already? Stay a little longer.": "b6c41fd844", "Thank you for inviting me. I brought some sweets.": "9fba33d915", "Thank you. The food smells wonderful.": "627c0b0421", "Yes, please. It is really delicious.": "af84ab175d", "I wish I could, but I have an early start tomorrow.": "e7b8f4acef"});
    Object.assign(AUDIO_MAP, {"Hello. Can I help you find something?": "a50a1acee8", "Yes, I am looking for a small plant.": "924f78cb94", "This one is popular. It grows well indoors.": "b149823c28", "Does it need a lot of sunlight?": "e0a7c242ed", "No, only a little light. Water it once a week.": "2dbc04cb9e", "That is easy. I will take this one, please.": "4886e99ccc", "Would you like a bag or a pot with it?": "b2622f3312", "A pot, please. How much is the total?": "7dc849630a"});
    Object.assign(AUDIO_MAP, {"Good afternoon. What seems to be the problem?": "1d086a1b1c", "The sole of this shoe is coming off.": "6bd358237e", "I can glue it and sew it. It will be strong.": "6e42263cb4", "Great. How long will it take?": "0fd2e6d3e3", "It will be ready in two days.": "bc4bd7999d", "That is fine. How much will it cost?": "3eaba89ed3", "It is a small job. I will give you a fair price.": "00b0d02236", "Thank you. I will come back on Thursday.": "1f663e69c7"});
    Object.assign(AUDIO_MAP, {"I am moving to a new apartment on Saturday. Are you free?": "e594e926b9", "Yes, I can help you move.": "0841f3fc94", "That would be great. What time can you come?": "68c2db2043", "I can be there at nine in the morning.": "6b9422506a", "Thank you for coming. The boxes are in the living room.": "b57d2203c5", "Where should I start? Which box is heavy?": "b0df8b3dc7", "We are done. Thank you so much for your help.": "ee4f6b6c54", "You are welcome. Call me if you need anything.": "984d92cf5c"});
    Object.assign(AUDIO_MAP, {"It is raining hard today. Can I help you?": "282e62d22f", "Yes, I need an umbrella, please.": "86213bf845", "I have a big one and a small one.": "5f6139c62d", "The small one is better. Can I see it?": "86a647883f", "It is light and strong. It is very good for the rain.": "100dc80a61", "It looks good. How much is it?": "7ec522bb38", "It is ten pounds. The rain will stop soon.": "c1a985aff3", "I will take it. Thank you for your help.": "6b7ce3e3c7"});
    Object.assign(AUDIO_MAP, {"Welcome to our bakery. What can I get for you?": "396d6de97f", "I would like a cake for ten people.": "e35e5b5d1b", "We have chocolate and vanilla. Which one do you prefer?": "4cd88a8418", "Vanilla, please. Is it fresh today?": "571e1ebb31", "Yes, we baked it this morning. Would you like a message on it?": "0c4f8252fb", "No, thank you. Can you put it in a box?": "55397fa7d2", "Of course. Here you are. Please carry it carefully.": "c2081f82ec", "I will. Thank you very much.": "217edbed1a"});
    Object.assign(AUDIO_MAP, {"Here is your lunch. Enjoy your meal.": "34f6d652c5", "Excuse me, this is not what I ordered.": "331caa947c", "I am sorry. What did you order?": "157167db63", "I ordered the grilled chicken with rice.": "58b89e1db1", "You are right. It was our mistake. We will fix it now.": "bf1f01635b", "Thank you. I do not mind waiting a little.": "9593c5c8de", "Here is the right dish. Sorry again for the wait.": "48811510b5", "It looks great. Thank you for fixing it.": "ecf7dc7019"});
    Object.assign(AUDIO_MAP, {"Hello. I am your new neighbor. I live on the third floor.": "7232e4e47b", "Nice to meet you. Welcome to the building.": "c9b47dcd0a", "Thank you. Have you lived here for a long time?": "a6cabf03f7", "Yes, for about five years. It is a quiet building.": "c7558351bd", "That is good to hear. Is there a market nearby?": "ea53f5d706", "Yes, there is a small market on the corner.": "540cb5fd6a", "Great, thank you. It was nice talking to you.": "4ff0c19082", "You too. Let me know if you need any help.": "04948b9f2c"});
    Object.assign(AUDIO_MAP, {"Good morning. The park is open until eight tonight.": "fc8816a8bb", "Thank you. Is there a place to sit in the shade?": "7ba58b7ec6", "Yes, there are benches under the big trees.": "ccc2ff2435", "Great. Where can I buy a bottle of water?": "363f686dd2", "There is a small kiosk near the fountain.": "7e0921c4e7", "Thank you. Is the park safe for children?": "bfaebd9756", "Yes, it is. There is a playground and I am here all day.": "de048ecced", "Perfect. Thank you for your help. Have a nice day.": "4b8038b384"});
    Object.assign(AUDIO_MAP, {"I bought this flashlight yesterday, but it does not work.": "7afc40b22c", "I am sorry about that. Do you have the receipt?": "1cfc602005", "Yes, here it is. Can I get a refund, please?": "8d62af070b", "I can give you a refund, or you can choose a new one.": "36a635d242", "I prefer a new one. Can you check that it works?": "2788c1d98f", "Yes, it works well. Here you are.": "a6a3aa29f2", "Thank you for your patience. Have a good evening.": "6aa23e1623"});
    Object.assign(AUDIO_MAP, {"Welcome. What would you like me to do?": "de79aaf96c", "These trousers are too long. Can you shorten them?": "77e748f05e", "Of course. Please stand here. I will measure the length.": "6bfa0f1b10", "Thank you. How many centimeters will you cut?": "dee01ceecd", "About four centimeters. It will look perfect.": "7e34977fe4", "Good. When can I pick them up?": "bb8ae6834d", "They will be ready tomorrow afternoon.": "5e0a0668aa", "Perfect. I will come tomorrow. Thank you.": "780ed03a1e"});
    Object.assign(AUDIO_MAP, {"Good morning. Everything here is fresh today.": "bdd8a0ccff", "Good morning. How much are the tomatoes?": "fd2f0dd607", "They are six pounds for one kilo.": "8ed6dbe005", "That is fine. I would like two kilos, please.": "3f9bfe9acc", "Anything else? The apples are very sweet.": "476db45f22", "Yes, half a kilo of apples, please.": "4f08a79487", "That is twelve pounds for the tomatoes and four for the apples.": "c131636855", "Here you are. Keep the bag, thank you.": "f5504f05cd"});
    Object.assign(AUDIO_MAP, {"I would like to top up my phone credit.": "9d70e9bce7", "Sure. How much credit do you want?": "354d1302e7", "Twenty pounds, please. Can you do it now?": "611d09c3d4", "Of course. What is your phone number?": "d840bf3dcf", "It is on this paper. Please check it carefully.": "7b27493936", "Done. Your credit is twenty pounds now.": "8b0b9395c8", "Great. Can I get a receipt, please?": "bc75ed84a5"});
    Object.assign(AUDIO_MAP, {"Hello, locksmith service. What is the problem?": "2f1ee3b713", "I left my key inside and the door is locked.": "7a5d3c03c0", "I understand. What is your address?": "f975ae486e", "It is building twelve, on the second floor.": "a0d2075d5b", "I can be there in thirty minutes.": "db6df4fb77", "That is fine. Will you damage the door?": "ffa684ca7b", "No, I have a special tool. It will not damage anything.": "29089cdef0", "Good. Please come as soon as you can. Thank you.": "0891756b2b"});
    Object.assign(AUDIO_MAP, {"Good afternoon. Language center. How can I help?": "e4a4e67a58", "I would like to register for an English course.": "c77cdded70", "Certainly. Do you prefer morning or evening classes?": "a958ab6b85", "I prefer evening classes. They start after my work.": "3fbb885011", "We have classes on Sunday and Tuesday at seven.": "25ecc49946", "That works for me. How long is each class?": "9b60e3f928", "Each class is two hours. You can start next week.": "3827476a0c", "Wonderful. I will come to register tomorrow.": "8198c1c358"});
    Object.assign(AUDIO_MAP, {"Hi there. Are you looking for something?": "e0c11f2e1a", "Yes, where can I find the cooking oil?": "acfd1c215b", "It is in aisle four, next to the rice.": "5c1aadb165", "Thank you. Is the large bottle on sale today?": "dd53994df9", "Yes, the large bottle is cheaper this week.": "b8d57814dc", "Good. Which checkout is open, please?": "f2e0eaa45d", "Checkout two is open. There is no line there.": "6cc8b515ee"});
    Object.assign(AUDIO_MAP, {"Welcome. What do you need today?": "b5ac9f048e", "I need ten copies of this paper, please.": "d5da0738e1", "Do you want them in black and white or in color?": "bf8a407011", "Black and white is fine. How much is each copy?": "ebae3847fd", "It is one pound for each copy.": "c22281be1a", "Okay. Can you make them double-sided?": "aeeec3f488", "Of course. Please wait five minutes.": "ef8836ddd7", "No problem. I will wait here. Thank you.": "377b27a47d"});
    Object.assign(AUDIO_MAP, {"Good evening. Can I help you?": "c07cfa3342", "Yes, I left my bag on the metro.": "aacb6cb173", "I am sorry to hear that. What does it look like?": "6ec8216eba", "It is a small black bag with a blue zipper.": "195d83b74a", "Which train were you on, and what time?": "174d719101", "I was on the six o'clock train to Giza.": "6862603dba", "Please leave your phone number. We will call you if we find it.": "42002f62dd", "Of course. Thank you for your help.": "4636194b12"});
    Object.assign(AUDIO_MAP, {"Hello, City Taxi. How can I help you?": "323902a121", "I need a taxi to the train station, please.": "3c24f69195", "Sure. Where are you now?": "8203abc819", "I am in front of the library on Nile Street.": "1e6391ca31", "When do you need the car?": "0b316d4d12", "As soon as possible. How long will it take?": "155d250b5b", "The car will be there in ten minutes.": "7704e46965", "Thank you. I will wait outside.": "5b76bc5ee5"});
    Object.assign(AUDIO_MAP, {"Hello, my friend. I am back from my trip.": "3e4d2416ec", "Welcome back. How was your trip?": "8bcaaf0008", "It was wonderful, but I am a little tired.": "48f5eb4aa8", "I am glad to hear that. Which city did you like most?": "0e159031e2", "I liked Alexandria the most. The sea was beautiful.": "ddbecda730", "That sounds nice. Did you take any photos?": "8a2c2c48a0", "Yes, many. Come to my house tomorrow and I will show you.": "bd475e457f", "I would love to. What time should I come?": "b147191f4e"});
    Object.assign(AUDIO_MAP, {"Welcome to the bookstore. Are you looking for a book?": "64d23c7dd7", "Yes, I want an easy book for learning English.": "12185b7658", "I recommend this one. It has short stories and pictures.": "f938c4a14d", "That looks good. Does it have an audio CD?": "2b1b9b7245", "Yes, it does. The price is forty pounds.": "7ea25c5ba7", "That is a good price. I will take it.": "2bc44c5b6a", "Would you like a bag for it?": "a242e88ff4", "No, thank you. I will carry it. Have a nice day.": "97ed37d0e9"});
    Object.assign(AUDIO_MAP, {"Good morning. How can I help you today?": "b0b42ff7a3", "I have a question about my electricity bill.": "11254f05bb", "Of course. What seems to be the problem?": "c3ecdd6313", "This month it is higher than usual. Why is that?": "98c9f4d829", "Let me check your account. Did you use more air conditioning?": "4dc679a876", "Yes, it was very hot. Can I see the details?": "9e7facb54a", "Here is the list. The use was higher in August.": "3ba55b8ff3", "I understand now. Thank you for explaining.": "11a429e6e6"});
    Object.assign(AUDIO_MAP, {"Reception. How can I help you?": "797b11be97", "Hello. Could I have an extra pillow, please?": "2163d49886", "Of course. Would you like anything else?": "ac8735e84b", "Yes, a blanket too. The room is a little cold.": "a2010f88ad", "I will send them up. What is your room number?": "64973cfb98", "It is room twelve. How long will it take?": "28d52f2ef4", "About ten minutes. Someone will knock on your door.": "cb4b5fc0cb", "Thank you very much. I will wait here.": "a70979ab78"});
    Object.assign(AUDIO_MAP, {"Welcome to the bike shop. What can I do for you?": "7cbd50d25a", "My bike chain is loose. Can you fix it?": "5f92574473", "Yes, I can. It is a small problem.": "7f7acafd9c", "Great. How much will it cost?": "69b00ba75f", "It will be fifty pounds. It takes half an hour.": "3db6f254db", "That is fine. I will come back later.": "7e07abd9bf", "Good. Your bike will be ready at four.": "27a83674b4", "Thank you. See you at four.": "db579fb705"});
    Object.assign(AUDIO_MAP, {"School office. How can I help you?": "dfeb15a1ff", "Hello. What time does school finish today?": "85ddfe8175", "Today it finishes at two o'clock.": "7548f84e5b", "Thank you. I will pick up my son at two.": "6c44f25cde", "What is his name and class, please?": "0a62fa8abf", "His name is Omar. He is in class four.": "d391b90c58", "Good. Please wait at the main gate.": "5103896f4d"});
    Object.assign(AUDIO_MAP, {"Hello. Can I help you with something?": "12fd5bf366", "Yes, I bought this shirt yesterday. It is too small.": "907419cc69", "I see. Do you have the receipt with you?": "2fb67ed237", "Yes, here it is. Can I change it for a bigger size?": "821afc5d83", "Of course. Let me find a large one for you.": "23acdc86e3", "Thank you. Is the price the same?": "63e8cb47da", "Yes, the price is the same. Here you are.": "624689fcd3", "It fits well now. Thank you very much.": "e469a9ed4b"});
    Object.assign(AUDIO_MAP, {"My watch has stopped. Can you check it?": "574d74ea2b", "I think the battery is old. I can change it.": "bcfdd95178", "Yes, please. How long will it take?": "70bdde2dc3", "Only ten minutes. You can wait here.": "a75de7a02d", "Okay. How much is the new battery?": "90470df7dc", "It is thirty pounds. It also has a one year guarantee.": "992e4dfa52", "That sounds good. Please go ahead.": "600f981d9f"});
    Object.assign(AUDIO_MAP, {"Welcome. Are you looking for something?": "6710271ea7", "Yes, I want to grow some herbs on my balcony.": "480edbdbd2", "Mint and basil are easy. Do you get much sun?": "d4f2c068d2", "Yes, the balcony gets sun all morning.": "1cdf331dc4", "Then take these seeds and this small pot.": "5a29f369c6", "Thank you. How often should I water them?": "9f2ca87af8", "Water them every two days. Not too much.": "b4789de24d", "I understand. Thank you for your advice.": "9bc89b64ba"});
    Object.assign(AUDIO_MAP, {"I need passport photos, please.": "e91dd74371", "How many photos do you need?": "109c5c2302", "I need six photos. How much is it?": "e8f3727df3", "It is sixty pounds for six photos. Please sit here.": "efe1a88cc8", "Okay. Should I look at the camera?": "6a59fdf425", "Yes, please. Done. The photos will be ready in ten minutes.": "aa844bb1dd", "Great. I will come back in ten minutes.": "43d982d919"});
    Object.assign(AUDIO_MAP, {"I would like a monthly internet plan for my phone.": "2ed46c0d15", "We have a ten gigabyte plan and a twenty gigabyte plan.": "e6313d7450", "What is the price of the twenty gigabyte plan?": "ab3b958399", "It is one hundred pounds per month.": "e4113b0f70", "That is a little expensive. Is there a cheaper plan?": "1748aea4ab", "Yes, the ten gigabyte plan is sixty pounds.": "2aab0f75a4", "That is better. I will take it, please.": "c3456585da"});
    Object.assign(AUDIO_MAP, {"Excuse me. Can I help you find something?": "abc82e8987", "Yes, I am looking for a toothbrush.": "fc94ce0f13", "They are in aisle five, next to the soap.": "cabac6a5c5", "Thank you. Where is aisle five?": "e9b5e02e16", "It is at the back of the store, on the left.": "cec5145417", "I see. Do you have a small one for travel?": "934a08e42e", "Yes, we do. It is next to the large ones.": "4ddc20b1a3"});
    Object.assign(AUDIO_MAP, {"Hi there. What would you like?": "79c49fe694", "I would like two falafel sandwiches, please.": "1458fb8661", "Sure. Do you want them with salad?": "1d04c02ed4", "Yes, with salad, but no onions, please.": "e91362be4b", "It will be ready in two minutes. Anything to drink?": "aabfdfe1f0", "No, thank you. How much is it altogether?": "6bd9597065", "It is twenty pounds. Here you are.": "d4f75f257a", "Here is the money. Thank you very much.": "372d7efa1c"});
    Object.assign(AUDIO_MAP, {"The cash machine kept my card. Can you help me?": "d3491541a2", "I am sorry to hear that. Which machine was it?": "126c0717b3", "It was the machine outside the bank.": "80f3382272", "Do you have your identity card with you?": "1438d3302f", "Yes, here it is. Can I get my card back?": "fa151cc784", "Yes. Please wait a moment. I will bring it.": "fd28a11f19", "Thank you. I will wait here.": "3a35c225c9"});
    Object.assign(AUDIO_MAP, {"Excuse me. Do you need some help?": "48f625fc9c", "Yes, please. I do not know how to use this machine.": "26f94d6f30", "No problem. Where do you want to go?": "996d6b1306", "I want to go to Tahrir Square. How much is the ticket?": "23dc05c187", "It is eight pounds. Press this button, then put in the money.": "77ed3f5129", "I have pressed it. Where do I put the money?": "9bb27163b0", "Put it here. Then take your ticket and your change.": "07c6e14aad", "I got it. Thank you for your help.": "0aff80b1ec"});
    Object.assign(AUDIO_MAP, {"Welcome. What are you looking for?": "581cb40666", "I am looking for running shoes, size forty-two.": "9733b5dded", "Try these. They are very light and comfortable.": "b6135d8144", "They feel a little tight. Do you have a bigger size?": "614b0a3984", "Here is size forty-three. Please try them on.": "77b0ef1fc3", "These fit well. How much are they?": "76c614b9cf", "They are four hundred pounds. They are on sale today.": "2817835bfd", "That is a good price. I will buy them.": "92f7416294"});
    Object.assign(AUDIO_MAP, {"Hello. What is the problem with your phone?": "92816be5e3", "The screen is broken. Can you repair it today?": "fcee1a2bc4", "Yes, I can. I need to change the whole screen.": "2e3c3fe43c", "How much will it cost? How long will it take?": "239ea85cce", "It will cost five hundred pounds. It takes about one hour.": "c9af6d6bde", "That is fine. Do you give a guarantee?": "7ea3c0bd36", "Yes, we give a three month guarantee on the screen.": "db332066a5", "Good. Please start now. I will wait outside.": "a57fb9252b"});
    Object.assign(AUDIO_MAP, {"Hello. Yes, the apartment is still available.": "30deaae160", "Good. How many rooms does it have?": "786d5c3cab", "It has two bedrooms, a kitchen and a small balcony.": "1bea679a47", "That sounds nice. What is the monthly rent?": "08b95a7116", "It is three thousand pounds a month. Water is included.": "bb1dad6486", "Okay. Can I see the apartment tomorrow?": "2e4d41cb4a", "Yes, of course. Come at five o'clock.": "2d633a8e9a", "Perfect. Please send me the address.": "671db689ce"});
    Object.assign(AUDIO_MAP, {"Good morning. How many tickets do you need?": "4d39c5fb21", "Four tickets, please. Two adults and two children.": "5920aef197", "The adult ticket is two hundred pounds. Children pay half.": "71f765cb84", "Okay. What time do you close today?": "99a13632b1", "We close at five o'clock. The last entry is at four.": "a9a77e6a35", "Thank you. Can we take photos inside?": "ec6a903eec", "Yes, you can take photos, but please do not touch the walls.": "7fe89d8dcf", "Of course. Thank you for telling us.": "ad111e21ba"});
    Object.assign(AUDIO_MAP, {"Hello. Are you the new neighbor?": "1482953176", "Yes, I moved in yesterday. When do they collect the trash?": "12a9d1688a", "They come every morning at eight. Leave the bag outside your door.": "7f7fba6a11", "I see. Is there a place for recycling too?": "4a738d8082", "Yes, there are blue bins behind the building.": "06ea1d15de", "Great. Which bin is for plastic bottles?": "2b4d94cb04", "The bin on the left. Welcome to the building.": "7ea2cc2be2"});
    Object.assign(AUDIO_MAP, {"Hello. What can I get for you?": "dde8889ab5", "A cold bottle of water, please.": "4e72c68b68", "Here you are. Would you like a snack too?": "04552410d4", "Yes, what kinds of chips do you have?": "764f2185a7", "We have cheese, salt and tomato.": "f89f78fc06", "I will take the cheese one. How much is everything?": "f37a9af2d3", "The water is ten pounds and the chips are fifteen. Twenty-five pounds.": "4b791a7d61"});
    Object.assign(AUDIO_MAP, {"Was everything fine with your meal?": "bf5dca73d4", "Yes, it was delicious. Can we have the bill, please?": "e980fd4f08", "Of course. I will bring it now.": "b9390e0a72", "Is the service charge included?": "b894b540f4", "Yes, it is included. The total is three hundred and fifty pounds.": "f70ced9f50", "Yes, of course. I will bring the machine.": "63017e0c9a", "Thank you. The food was very good.": "93b101c104"});
    Object.assign(AUDIO_MAP, {"Hi. You look worried. What is wrong?": "e51ed7093b", "The printer is not working. Can you help me?": "434433d356", "Let me see. There is no paper in the tray.": "21b4dd6a2b", "Oh, I see. Where do you keep the paper?": "4d5090b583", "It is in the cupboard next to the window.": "661134d96a", "Thank you. I will get some now.": "df574955b3", "It is printing now. Is it working?": "f6edb1c647", "Yes, it works. Thank you for your help.": "8cc177afc2"});
    Object.assign(AUDIO_MAP, {"Hotel Nile View. How can I help you?": "99fd52777b", "Hello. Do you have a room for tonight?": "01ad281186", "Yes, we do. Would you like a single or a double room?": "7d78ca1906", "A double room, please. How much is it per night?": "bf8403c663", "It is one thousand two hundred pounds, with breakfast.": "3271f17ef1", "That is fine. Is there a pool or a gym?": "a203ed447e", "There is a small gym. May I have your name, please?": "5622342736", "My name is Karim. I will arrive at eight.": "c6892a48a7"});
    Object.assign(AUDIO_MAP, {"Not yet. What do you recommend?": "73bd83787f", "The grilled chicken is very popular. It comes with rice.": "61829516b1", "That sounds good. Is it spicy?": "60fbc9e4fe", "No, it is not spicy. It is very mild.": "25577a6eca", "Perfect. I will have the chicken, please.": "dd58a53552", "Would you like something to drink with it?": "f843c44b3e", "Just water, please. Thank you.": "951f7247af"});
    Object.assign(AUDIO_MAP, {"Hi. Do you need something?": "503cb5e9bb", "Yes. Do you have a phone charger?": "baca8b7e09", "Yes, I do. What kind of phone do you have?": "ad19f79b54", "It is a small Android phone.": "d94b4cc03e", "Here you go. You can use it at my desk.": "19408f3e3d", "Thank you. Can I use it for twenty minutes?": "4fc9c0b1c5", "Of course. Take your time.": "615dad082d", "That is very kind of you. Thanks again.": "2f69510e98"});
    Object.assign(AUDIO_MAP, {"Is this the right street?": "8246ea69a1", "Yes. Please stop near the green gate.": "a2cd723584", "Here? Or a little further?": "f8f3f38e5d", "A little further, please. After the bakery.": "f95562517d", "We are here. The fare is forty pounds.": "a26a1ee616", "Thank you. Have a good day.": "6511bf5839", "Thank you. You too. Goodbye.": "f0d66a54c0"});
    Object.assign(AUDIO_MAP, {"Is everything fine?": "d538a8d1e1", "Excuse me, the soup is cold.": "796c719d3d", "I am sorry. Would you like me to warm it up?": "4cc09d57c4", "Yes, please. Could you warm it up?": "ed67c6f3ba", "Here is your soup. Is it hot enough now?": "878ed8191b", "Yes, it is perfect now. Thank you.": "361b4529d3", "Enjoy your meal.": "337ca21271"});
    Object.assign(AUDIO_MAP, {"Excuse me. Could you take a picture of us?": "f554bea09e", "Sure. Should I take it vertical or horizontal?": "01ed2f290e", "Vertical, please. Can you get the whole building?": "726ce42003", "Okay. Smile. One, two, three.": "02a387bfe8", "Could you take one more, please?": "2fb60e7531", "Here you are. They look nice.": "a7044add91", "Thank you very much. That is very kind of you.": "98d4eaea26"});
    Object.assign(AUDIO_MAP, {"Which floor?": "22e4463437", "The fifth floor, please.": "dd5eab2c2e", "Okay. I am going to the eighth floor.": "fd06016f12", "Thank you. Is this the lift to the offices?": "25d17b5064", "Yes, it is. This is the fifth floor.": "5f42a049a1", "Excuse me. I am getting off here.": "755a3d18f7", "Sure. Have a nice day.": "6c8869b14a", "Thank you. You too.": "7c8e6fca81"});
    Object.assign(AUDIO_MAP, {"Your total is thirty pounds.": "8d89053384", "Excuse me. I think there is a mistake.": "0f6c48073e", "What is the problem?": "d2d42d3514", "I ordered one coffee, but you charged me for two.": "542adaa646", "Let me check. Yes, you are right.": "d8d2726c55", "Thank you. Could I get a refund, please?": "3ec3cb6a03", "Here is your money. I am sorry about that.": "0aebe15dc4", "That is okay. Thank you for your help.": "5d74cb5aaa"});
    Object.assign(AUDIO_MAP, {"Good morning. Are you looking for parking?": "ad37c6a4bd", "Yes, please. Is there a free space?": "b05edcbe99", "Yes. Go straight, then turn left.": "db11abdf33", "Thank you. How much is it for two hours?": "24cc5e57ef", "It is twenty pounds. Please take this ticket.": "0f786cf046", "Okay. Where do I pay?": "52d04bc14a", "You pay at the machine before you leave.": "050ebe2013"});
    Object.assign(AUDIO_MAP, {"Hello. What is your name, please?": "259ab0d57d", "My name is Karim Hassan.": "cf709bfcc2", "Sorry. Could you spell your last name?": "6941f38ce5", "Of course. It is H, A, S, S, A, N.": "25265865b8", "Thank you. And what is your phone number?": "eb5931acbf", "It is zero one zero, one two three, four five six seven.": "26115cef08", "Perfect. You are all set.": "2ceff77c55"});
    Object.assign(AUDIO_MAP, {"Hello, this is Omar. How are you?": "f95b630866", "Hello, Omar. I am sorry, but I cannot come today.": "8ba559a9c8", "That is okay. What happened?": "0428cd4182", "I have a family matter. Can we move the meeting to tomorrow?": "5ed41e0497", "Let me check. Tomorrow at ten works for me.": "03592190d6", "Perfect. Ten o'clock is good for me too.": "5c50e05d6d", "Great. See you tomorrow.": "02aacffb05", "Thank you for understanding. See you tomorrow.": "ef73137c3b"});
    Object.assign(AUDIO_MAP, {"Hello?": "ec6b08776d", "Hello. Is this Samir?": "b8ff4d077c", "No, I am sorry. I think you have the wrong number.": "5333110a43", "Oh, I am sorry. I dialed the wrong number.": "fb026ed3ea", "No, this is a different number. That is okay.": "f4b6766052", "Thank you. I will check the number again.": "aea4adf0e3", "No problem. Goodbye.": "6ed18cdd11", "Sorry again. Have a nice day.": "0e687f5a55"});
    Object.assign(AUDIO_MAP, {"Welcome. Are you looking for a gift?": "cea4c238e4", "Yes. I need a small gift for my friend.": "5619a7ddae", "How about this wooden box? It is very popular.": "6aa433ed8c", "That is nice. How much is it?": "74f01e03bd", "It is sixty pounds.": "65ac3deebb", "That is a bit expensive. Do you have something cheaper?": "0b7007367b", "Yes. This one is thirty pounds. Do you want it wrapped?": "b25e48ede4", "Yes, please. I will take it.": "71cecf6f93"});
    Object.assign(AUDIO_MAP, {"Hello.": "9b56d519cc", "Hello. Is this the line for the bakery?": "de8a8d2376", "Yes, it is. I am the last one.": "2af69a8245", "Thank you. So I am behind you.": "63d61ab7b6", "It is almost my turn. Please go ahead if you are in a hurry.": "2bdf964613", "That is kind of you, but I can wait.": "8a6a08265d", "Next, please. What would you like?": "a11b7dcfd6", "Hello. I would like six rolls, please.": "f8f8b2b180"});
    Object.assign(AUDIO_MAP, {"Hi. How is your week going?": "7b3f50d809", "Good, thanks. Next Friday is my birthday.": "1095da1474", "Oh, happy early birthday! Are you doing anything special?": "d52743e033", "Yes. I would like to invite you to lunch.": "e412861593", "Thank you! That is very kind. What time?": "66a6fcf239", "It is at two o'clock, at my house.": "1a962fd12b", "Great. I will be there. Can I bring something?": "7ea44fea64", "Just yourself. I hope you can come.": "504cf1eff4"});
    Object.assign(AUDIO_MAP, {"Hi! Good to see you.": "4b1d3ecc2d", "Hi, Omar. This is my friend, Adam.": "9e7fadd4eb", "Nice to meet you, Adam. How do you two know each other?": "fcc2752656", "We work in the same office.": "14ba969df4", "Oh, nice. How long have you worked there?": "a0f3f63f4e", "I have worked there for three years.": "72d89b3bf3", "It was nice meeting you both. See you soon.": "555c8edbaf", "Nice meeting you too. See you soon.": "4095940f45"});
    Object.assign(AUDIO_MAP, {"Hello. Customer service. How can I help you?": "4b99fe028d", "Hello. I ordered a jacket online last week.": "20f7dc28b4", "Do you have the order number?": "1326479db2", "Yes. It is four five six seven.": "658ff47b99", "One moment. Your order is on the way.": "af6ae6f97b", "When will it arrive?": "ef9c3ec565", "It will arrive in two days.": "f6a6eaf014", "Okay. Thank you for checking.": "e50da6118d"});
    Object.assign(AUDIO_MAP, {"Hello. Can I speak to the manager?": "507c64538d", "Yes. This one does not work.": "8df97215d1", "I am the manager. What happened?": "29fd35bbb2", "I bought it yesterday.": "6b61cc2442", "I am sorry. I can give you a new one.": "9ae14d2540", "Thank you. That is very kind.": "5846065ede"});
    Object.assign(AUDIO_MAP, {"Hi. Thank you for coming.": "0103c3b53e", "Hi. How are you feeling today?": "390b8d2265", "I am a little tired, but better.": "241b18560f", "I brought you some fruit.": "159db29198", "That is very nice. Please sit down.": "e7761d727d", "Thank you. Do you need anything?": "9cb95ac8e5", "No, thank you. Just stay and talk.": "a4a6fa5b32", "Okay. I can stay for an hour.": "f87ec6eb09"});
    Object.assign(AUDIO_MAP, {"I need two notebooks and a pen.": "12e1c5fc34", "These notebooks are on the shelf. Which color do you like?": "cd89ab534a", "I like the blue one.": "d501da77d8", "Here you are. That is ten pounds.": "f803772408", "Here is the money.": "11acbc26c5", "Here is your change. Do you need a bag?": "f3d312e41e", "No, thank you. I have a bag.": "39689a9396"});
    Object.assign(AUDIO_MAP, {"Good morning. Can I help you?": "e422806674", "Yes. I am looking for a backpack.": "8fe8108a17", "This one is good. It is two hundred pounds.": "27bea24384", "It is a little expensive for me.": "4bbf2291f1", "I understand. Let me think.": "910fd7fec2", "Do you have a cheaper one?": "efbe87c86c", "Yes. This one is one hundred and fifty pounds.": "7156a0ca78", "That is good. I will take it.": "3bb8b862ea"});
    Object.assign(AUDIO_MAP, {"Hello. The tap in my kitchen is leaking.": "abb529540d", "Where is your house?": "523a6b3e04", "It is on Garden Street, number twelve.": "6847e76fc0", "I can come tomorrow morning.": "e5e9f39392", "Great. What time can you come?": "b59c8e9225", "I can come at nine.": "e67d21c9de", "Nine is fine. See you tomorrow.": "c08b34e246"});
    Object.assign(AUDIO_MAP, {"Good afternoon. What do you need today?": "78cb70ce19", "I want to buy a washing machine.": "d625b77b7f", "This one is new and quiet.": "230f3a36d8", "How long is the warranty?": "a5c9b6779a", "The warranty is two years.": "5feb114209", "Can you deliver it to my house?": "f7d908112b", "Yes. We can deliver it on Thursday.": "85d5d9d162", "Thursday is good. Thank you.": "70200d0947"});
    Object.assign(AUDIO_MAP, {"I need to renew my ID card.": "2bf8381398", "Do you have your old card?": "5f0eff5dfc", "Yes. Here it is.": "c4e75234f5", "Please fill in this form.": "341165818f", "Okay. Where do I sign?": "16013c9700", "Sign here. Please come back in one week.": "fc621d0bd4", "Thank you. I will come back next week.": "d6bc1c72fd"});
    Object.assign(AUDIO_MAP, {"I would like a new pair of glasses.": "bb7a8ae7ad", "Which frame do you like?": "7830393dc2", "I like this black one.": "12c849ee04", "Please try it on.": "e35f53cefe", "It is eighty pounds. It will be ready in three days.": "fd63663846", "Okay. I will come back on Sunday.": "73020cfa08"});
    Object.assign(AUDIO_MAP, {"Hello. What are you looking for?": "8c8ed63ee5", "I need a keyboard for my laptop.": "85d1010c6c", "We have a small one and a big one.": "f8368b54fb", "I will take the small one.": "809db40677", "Do you need a mouse too?": "e3bfa51219", "No, thank you. I have one.": "1499bc4e62", "That is one hundred and twenty pounds.": "95ea6980af"});
    Object.assign(AUDIO_MAP, {"I want a new SIM card.": "fcc3e4a67c", "Do you have your ID?": "1aa4dab828", "Which package do you want?": "9102bfbd1b", "The small one, please.": "d5d216d261", "Done. Please turn your phone off and on.": "9fedb626c0", "Okay. Thank you for your help.": "c09e0f7701"});
    Object.assign(AUDIO_MAP, {"Hello. Where are you?": "d601dd6cc2", "I am in front of your building.": "4fff42156c", "Okay. I will come down in two minutes.": "9ba93f6a9a", "No problem. I will wait for you.": "fb61a1c9c4", "I am coming now. Which car is yours?": "63d23e7f6b", "It is the white car near the door.": "bd058377c1", "I see you. Thank you for waiting.": "05f5e077a2", "You are welcome. Let us go.": "7f4b2c2d12"});
    Object.assign(AUDIO_MAP, {"Here is the bill. It is ninety pounds.": "adaa8a192d", "Can we split the bill?": "831524675a", "Of course. Each person pays forty-five pounds.": "14a09543ca", "Great. I will pay my part.": "3926760da0", "Let me pay this time. You paid last time.": "2f56530775", "Thank you. Next time is mine.": "49ad1633a3", "Here is your change. Have a nice day.": "6603bfccb1"});
    Object.assign(AUDIO_MAP, {"Excuse me. Is this seat free?": "a1418e2a91", "Please take my seat.": "e01e66a31b", "Thank you, young man. You are very kind.": "af5143ddc4", "You are welcome. It is my pleasure.": "3b7e18ff09", "Which station are you going to?": "3c459348cd", "I am going to the next station.": "1671174418", "This is the next station.": "b841311cc6", "Have a good day, sir.": "93f139f3e1"});
    Object.assign(AUDIO_MAP, {"What flavor would you like?": "fce355f2fd", "I would like chocolate, please.": "4aa51ac4c6", "Would you like it in a cup or a cone?": "45a0eb5782", "A cone, please.": "d8182f2f54", "One scoop or two scoops?": "a563d4b426", "Two scoops, please.": "68540dc1ed", "Thank you very much.": "a0908b8319"});
    Object.assign(AUDIO_MAP, {"How many tickets do you need?": "97c88654f2", "I need two tickets, please.": "701476d1a8", "Which show do you want?": "c4f655ea0e", "The seven o'clock show, please.": "3cd21048b7", "That is one hundred pounds.": "52b1d9595d", "Here are your tickets. Enjoy the movie!": "871fd4701a"});
    Object.assign(AUDIO_MAP, {"The car makes a strange noise.": "60253c82c9", "I need to check the engine.": "c6d7d29bcf", "It will take about two hours.": "6daeb8eddb", "How much will it cost?": "870cad49db", "It will cost about three hundred pounds.": "078cc176d0", "Okay. Please start the work.": "d9fd748e14"});
    Object.assign(AUDIO_MAP, {"May I see your passport, please?": "253db47f0a", "Here is my passport.": "dea0cbc806", "What is the purpose of your visit?": "6c90c7fed4", "I am here for work.": "e03835cc94", "How long will you stay?": "2e04776c32", "I will stay for one week.": "fe1a12e2a7", "Everything is fine. Welcome!": "0df2e61835"});
    Object.assign(AUDIO_MAP, {"How can I help you?": "13e773d24a", "I would like to clean this suit.": "76cd576141", "We can do it for you.": "de4f69a4dd", "When will it be ready?": "8c8b52c93f", "It will be ready on Thursday.": "475d323568", "It is fifty pounds.": "e72c33300c", "Okay. I will come on Thursday.": "442972bdf9"});
    Object.assign(AUDIO_MAP, {"What do you need today?": "81353632e3", "I need a light bulb, please.": "85c6e10188", "Which one do you want, white or yellow?": "19a5f4718b", "The white one, please.": "27091add0c", "It is twenty pounds.": "7253c6e0a0", "Does it work well?": "ea71138ed0", "Yes, it works very well.": "6fead0c9fa", "Okay. I will take it.": "c54a7f4c41"});
    Object.assign(AUDIO_MAP, {"Are you ready for the exam?": "a022fafa7e", "Yes, I studied all week.": "f08090be52", "You have one hour. Please begin.": "2338fde5fe", "May I ask a question?": "9094e8afcb", "Yes. What is your question?": "79d4d2a996", "What does this word mean?": "85477505cb", "Time is up. Please stop writing.": "767f36c70b", "Okay. Here is my paper.": "b05a066193"});
    Object.assign(AUDIO_MAP, {"Welcome. What can I get you?": "0974a8bdcc", "I would like a chicken burger, please.": "9e24285583", "Would you like a drink with that?": "85d615dc3f", "Yes, a cold drink, please.": "f43e12c183", "Is it for here or to go?": "fa5da98697", "To go, please.": "287c8b8d25", "That is sixty pounds. Please wait for your number.": "502081aa88", "Okay. I will wait here.": "c4c844c326"});
    Object.assign(AUDIO_MAP, {"I would like to check out, please.": "863d6346a7", "What is your room number?": "eb55903906", "My room number is two oh five.": "33a91ad804", "Your total is nine hundred pounds.": "0a9511d847", "Yes, of course. Is there anything else?": "ba97b32553", "Yes, please call me a taxi.": "4173c88084"});
    Object.assign(AUDIO_MAP, {"Hello. Do you need help?": "fcfae17fc0", "Yes, where is the nearest mosque?": "ec9a74b9ff", "Go straight, then turn right at the corner.": "7b12ce577a", "No, it is five minutes on foot.": "12a2f92d56", "You are welcome. The prayer starts at one o'clock.": "a0c3aecbca", "Great. Thank you very much.": "5de97dbe9b"});
    Object.assign(AUDIO_MAP, {"Thank you for coming. Please come in.": "b3943b6d63", "How are you feeling today?": "5667deffa5", "I am a little better, thank you.": "1d33e705e9", "I am glad to hear that.": "dc4c4db150", "Yes, please. I would love some tea.": "2cf333cb12", "Thank you for visiting me.": "3d2dc98921", "Get well soon, my friend.": "d1c3a71b9d"});
    Object.assign(AUDIO_MAP, {"Eid Mubarak!": "af0cfc7f78", "Eid Mubarak! I hope you have a happy Eid.": "1936e57fac", "Thank you. Please take some sweets.": "cb619beec8", "Thank you. They look delicious.": "74816384fd", "Are you going to visit your family today?": "bb41237712", "Yes, I am going to visit my family after lunch.": "34386d599c", "Have a wonderful day.": "58b3e691b6", "Thank you. Enjoy the holiday.": "8d82abc69c"});
    Object.assign(AUDIO_MAP, {"Can I help you with the machine?": "bd64748539", "Yes, please. I want to take out some cash.": "c43ec092f3", "Please put the card in again.": "bcdbb1625c", "Okay. The card is in now.": "2ffe3af343", "Did you enter the right PIN?": "c5e01a4cdf", "No, I made a mistake. I will try again.": "51c5054097", "Do not forget your card.": "8f35ed678b", "Thank you. I have my card.": "e6f5a3832a"});
    Object.assign(AUDIO_MAP, {"What kind of wash do you want?": "e98965744c", "I want a full wash, please.": "03aa874c9a", "It will take about thirty minutes.": "d007d922c1", "That is fine. I will wait here.": "22042d682b", "Should I clean the inside too?": "b1e4b02e4d", "Yes, please clean the inside too.": "0cad31f37b", "Your car is ready.": "daab84e821", "Thank you. It looks very clean.": "22996077f5"});
    Object.assign(AUDIO_MAP, {"What size fridge do you need?": "c78060fa82", "I need a small fridge for two people.": "0a48063790", "This one uses very little electricity.": "aab437e4cf", "That is good. How long is the warranty?": "393ba27f3a", "Good. Can you deliver it to my home?": "6f8ff8172e", "Yes, we can deliver it tomorrow.": "230c401707"});
    Object.assign(AUDIO_MAP, {"Are you looking for something for your living room?": "132489ccfb", "Yes, I want a comfortable sofa.": "558c591e48", "This sofa comes in blue and gray.": "596c7b0b2e", "I like the gray one. How much is it?": "305da9c4e3", "It is nine thousand pounds.": "80150d1593", "That is a little expensive. Do you have a discount?": "e59d983876", "I can take ten percent off.": "256b246e73", "That sounds good. I will take it.": "4d8186841c"});
    Object.assign(AUDIO_MAP, {"Do you want a boat ride on the Nile?": "f0c0cfae6d", "Yes, how much is an hour?": "d7800a6c35", "It is one hundred pounds for the boat.": "3fcb4cb47b", "That is fine. How many people can come?": "505732495c", "Up to six people can come.": "2eddab788d", "Good. We are four people.": "7430160364", "I hope you enjoyed the ride.": "6269409d86", "Yes, thank you. It was beautiful.": "09292ebd07"});
    Object.assign(AUDIO_MAP, {"What would you like today?": "d1dc936eba", "I would like some cumin, please.": "8ee5066f56", "How much do you want?": "49276564fc", "I want two hundred grams.": "13ffd68ee0", "Yes, I also need some pepper.": "a8e69bbddc", "That is all. It is thirty pounds.": "2ff7d437e4", "Here you are. Thank you very much.": "2f2257e1f0"});
    Object.assign(AUDIO_MAP, {"Hello. The power is off in my apartment.": "c6f25d8a67", "Is the power off in the whole building?": "8674654930", "No, only in my apartment.": "906d6779f2", "Please check the fuse box near the door.": "88eec414aa", "I checked it. One switch is down.": "d2650655f2", "Do not touch it. I will come in one hour.": "503be02fd3", "Thank you. I will wait for you.": "298ddcfa80"});
    Object.assign(AUDIO_MAP, {"Hi! I heard you graduated today.": "d5850bcb1b", "Congratulations! I am very proud of you.": "cfe9a04598", "Thank you. It was four years of hard work.": "4aa1c28303", "You worked hard, and you deserve it.": "d16e023461", "Can you come to the party on Friday?": "09df4b5fd7", "Yes, I would love to come.": "d09139deb8", "Great. I will send you the address.": "99a6e9feeb", "Thank you. See you on Friday.": "d09ac57916"});
    Object.assign(AUDIO_MAP, {"Good afternoon. Who are you here to see?": "e41682b22d", "I am here to see my uncle.": "3e23fbcad4", "What is his name?": "39f2025fd3", "His name is Hassan Ali.": "3c0d4909df", "He is in room two hundred and five.": "b6342c743e", "Thank you. Which floor is that?": "3cb8c553fa", "It is on the second floor. Visiting hours end at eight.": "22bb304ec8", "Thank you. I will not stay long.": "7a27ba95bb"});
    Object.assign(AUDIO_MAP, {"I am looking for headphones.": "aab814d37f", "Do you want wired or wireless ones?": "7d057933fb", "I prefer wireless ones, please.": "1545c18f1b", "These ones have a good battery.": "9b50019726", "How long does the battery last?": "80420b20cf", "It lasts about ten hours.": "7cabc653a4", "That is good. I will buy them.": "44ed124a42"});
    Object.assign(AUDIO_MAP, {"Good morning. Everything is fresh today.": "d6d86962c5", "Good morning. I need some potatoes.": "92db2c1a2d", "How many kilos do you want?": "7c375d231d", "Two kilos, please.": "f214f6e083", "Do you want cucumbers too?": "7fbe30b192", "Yes, one kilo of cucumbers, please.": "779fe805d6", "Here you go. It is twenty pounds.": "7687cb9e62", "Thank you. Keep the change.": "a1e3fdeaf0"});
    Object.assign(AUDIO_MAP, {"Do you have a question?": "c2988de2aa", "Yes, I do not understand the homework.": "48e8a6c6c6", "Which part is difficult for you?": "3f82cee503", "The second question is difficult.": "4c9c25664a", "Read the question again slowly.": "1f6e3fecd8", "Could you explain it one more time?": "97ce5c95ae", "Now do you understand?": "361405f01c", "Yes, now I understand. Thank you.": "c4b22b3c4c"});
    Object.assign(AUDIO_MAP, {"I would like to join the swimming pool.": "225b9dead9", "We have a monthly membership.": "ace7b5e717", "How much is the monthly membership?": "4c74ff0451", "It is four hundred pounds a month.": "641c66a7ec", "What are the opening hours?": "755b37d5fe", "We open from eight in the morning until ten at night.": "1bce8fe6e3", "Great. I would like to start tomorrow.": "e947d7552f"});
    Object.assign(AUDIO_MAP, {"Hello. Are you here to help?": "598940d716", "Yes, I would like to volunteer.": "8241c24d2a", "Thank you. We start at nine.": "afc45698f5", "What should I do first?": "df97243859", "Please collect the trash in these bags.": "93722ad33d", "Okay. Do I need gloves?": "0d6603b7a1", "Yes, here are some gloves.": "fdd65e67ad", "Thank you. I am ready to start.": "d29506d8b9"});
    Object.assign(AUDIO_MAP, {"Good morning. Do you have today's newspaper?": "8cb284d44b", "Yes, here it is. Anything else?": "ef66dc32d9", "Yes, I would like a bottle of water.": "1eef3e18a9", "Small, please. How much is everything?": "8bf4ae7eec", "It is ten pounds in total.": "bb92b4f90a"});
    Object.assign(AUDIO_MAP, {"Yes, where is the bus stop?": "95587bcab1", "It is near the bank, on the left.": "36733a9be4", "Thank you. Which bus goes to the airport?": "efdf9cfe66", "Take number twenty.": "9dd9b7960f", "Okay. How often does it come?": "de3fe43fed", "Every ten minutes.": "ac6c731930"});
    Object.assign(AUDIO_MAP, {"Hello. What do you need?": "cff1955836", "I am looking for an alarm clock.": "2218657a57", "We have a black one and a white one.": "a7d0d2575f", "Can I see the black one, please?": "88bae53828", "Here you are. It is very loud.": "bd9f1e3f65", "Good. Does it have batteries?": "28766cfaa9", "Yes, the batteries are included.": "bbb57ac8a6", "Great. I will take it.": "93ab5578ff"});
    Object.assign(AUDIO_MAP, {"I would like to print this photo.": "02fd9aae8f", "Which size do you want?": "a8e2eb1240", "I want the small size, please.": "c86c4c2a47", "Okay. Do you want one copy or two?": "8e714ca7cb", "Two copies, please. When will it be ready?": "0d818607a2", "It will be ready in twenty minutes.": "f3ba4a4a3a", "Perfect. I will wait outside.": "7dc2aa1635"});
    Object.assign(AUDIO_MAP, {"I would like to book a tennis court.": "2b1c78eda5", "Sure. For what time?": "585aa2e81c", "For five o'clock, please.": "2fc56c6a0a", "Okay. How long do you need it?": "951b0c90fc", "For one hour. How much is it?": "9cc3483bd7", "It is fifty pounds per hour.": "0b33c79b15", "That is fine. I will pay now.": "a6d5703f8a"});
    Object.assign(AUDIO_MAP, {"Good morning. How many tickets?": "aef8db63b7", "Two tickets, please. How much are they?": "0d99e7ab9d", "They are forty pounds each.": "8d781edd4f", "Okay. What time does the zoo close?": "a2e4544117", "It closes at six.": "3668116982", "Thank you. Where can I see the lions?": "0b6e302191", "Go straight, then turn right.": "16d561de09"});
    Object.assign(AUDIO_MAP, {"I need white paint for my room.": "e36cc27133", "How big is the room?": "edc82f748f", "It is small. How many cans do I need?": "af8782c9bc", "Two cans are enough.": "dee39618ba", "Good. Do you also have brushes?": "be081f912c", "Yes, they are on the second shelf.": "dab5a7533e", "Thank you. I will take two cans and one brush.": "3c2ceac5f1"});
    Object.assign(AUDIO_MAP, {"I would like some flowers for a friend.": "e9122e371d", "Sure. What is the occasion?": "b26332d17f", "He has a new house. Which flowers are good?": "c22d8cc728", "These yellow flowers are very nice.": "296e4e9c41", "I like them. How much is one bunch?": "08a6a7d446", "Okay. I will take one bunch, please.": "7e353d73cb"});
    Object.assign(AUDIO_MAP, {"Good evening. What do you need?": "aabb1ca017", "I need these shirts ironed, please.": "95d40933e2", "How many shirts do you have?": "6042117476", "I have five shirts. When can I collect them?": "9fbf96c3e4", "They will be ready tomorrow morning.": "26c63c5e46", "That is good. How much is it for five shirts?": "6f55b44149", "It is thirty pounds in total.": "5c1daa29e2", "Okay. Here you are. See you tomorrow.": "e59796b635"});
    Object.assign(AUDIO_MAP, {"Welcome. Can I help you?": "428383bd77", "I am looking for curtains for my bedroom.": "b40eafefb5", "What color do you prefer?": "1f46cd6b07", "I prefer light blue. Do you have it?": "172e3efe93", "Yes, we have this one.": "c1e212954f", "It is nice. How long is it?": "eccc11d832", "It is two meters long.": "56f1a4cdb9", "Perfect. I will take two, please.": "bbfc29aa20"});
    Object.assign(AUDIO_MAP, {"I would like to buy a new mattress.": "d35202a29b", "What size do you need?": "396e48fa16", "I need a single one. Is it comfortable?": "8a09fc8043", "Yes, it is very comfortable.": "7346372425", "Good. How long is the warranty?": "d44c9dba11", "The warranty is for two years.": "5109a30b50", "Great. Can you deliver it to my home?": "bb87366c76"});
    Object.assign(AUDIO_MAP, {"Good afternoon. Can I help you?": "18f1d72f5a", "Yes, I need an electric kettle.": "c705ac1af7", "This one is very popular.": "5014cbcd07", "Does it turn off by itself?": "fba227efa7", "Yes, it has an automatic switch.": "fde92364ec", "That is good. How much is it?": "17bb5662c7", "It is one hundred fifty pounds.": "daa60c7494", "Okay. Can I pay by card?": "72d3fa0234"});
    Object.assign(AUDIO_MAP, {"I want a ceiling fan for my living room.": "6ac134d6f2", "This one has three speeds.": "e19a575cf2", "Is it quiet? My room is small.": "ecf80735e5", "Yes, it is very quiet.": "c1507caec8", "Good. Does it come with a remote control?": "5ad5f0d38c", "Yes, and we can install it for you.": "a3511e41e4", "Excellent. I will take it, please.": "d65ed50ca5"});
    Object.assign(AUDIO_MAP, {"I need a school bag for my son.": "6588c4ebe6", "How old is he?": "52b2a7756c", "He is eight years old. Is this bag heavy?": "0d8ecd0ccf", "No, it is very light.": "a8d787bfaa", "Good. Does it have a lot of pockets?": "9e1e0f492b", "Yes, it has five pockets.": "7657bcc31c", "Perfect. I will buy this one.": "e04efd4fc1"});
    Object.assign(AUDIO_MAP, {"I am looking for a frying pan.": "d0e15c2672", "Which size would you like?": "c057ebe881", "A medium one. Is it non-stick?": "1db5ed61ad", "Yes, nothing sticks to it.": "ad72b81728", "That is great. Can I use it on gas?": "a70e136580", "Of course, you can use it on any stove.": "46a3ec6047", "Wonderful. I will take it.": "3b06e5605e"});
    Object.assign(AUDIO_MAP, {"I would like to buy sunglasses.": "7f745ddac6", "Which color do you prefer?": "2d0abdccff", "Black, please. How much are they?": "28f4dd0f4e", "They are two hundred pounds.": "8a8a3349c2", "That is fine. Can I try them on?": "0d3d73565a", "Yes, of course. The mirror is here.": "c9c7d8c4df", "They look good. I will take them.": "614a416860"});
    Object.assign(AUDIO_MAP, {"I need a hair dryer.": "1f60290829", "Do you want a small one?": "dc7f2c77f3", "No, a strong one. Is there a warranty?": "e4f59cff8f", "Yes, there is a one year warranty.": "5b56e80ba8", "It is three hundred pounds.": "67931dfd21", "Fine. I will take it.": "9eaa415a62"});
    Object.assign(AUDIO_MAP, {"I want a scarf for winter.": "ff3ae3c7a1", "Do you prefer wool or cotton?": "c18203def4", "Wool, please. Is it long?": "4ec82a1f39", "Yes, it is very long.": "a44ef1fa71", "That is perfect. What is the price?": "2f807ea39f", "It is one hundred pounds.": "13e2213cdf", "Good. I will take it.": "af6640b121"});
    Object.assign(AUDIO_MAP, {"I am looking for a belt.": "85bc139280", "I am size thirty-two. Is it leather?": "9810cbc75b", "Yes, it is real leather.": "17e8a03712", "It is eighty pounds.": "62156df715"});
    Object.assign(AUDIO_MAP, {"I need a bath towel.": "a5c0a54267", "A large one. Do you have it in blue?": "656751af7f", "Yes, we have blue and white.": "7562aa9ca7", "Blue, please. How much is it?": "310aad3a0d"});
    Object.assign(AUDIO_MAP, {"I want house slippers.": "b57115405e", "What size do you wear?": "982d2d851c", "I wear size forty-two. Are they comfortable?": "7dbed173bf", "Yes, they are very soft.": "bffaba3b8a", "That is good. How much are they?": "7b38c4b19c", "They are forty pounds.": "fe7b602965", "Fine. I will take them.": "44dc27e881"});
    Object.assign(AUDIO_MAP, {"I need a calculator.": "30c6c7ae5b", "Do you want a simple one?": "a0d778958e", "Yes, a simple one. Does it have a battery?": "3430dbe8f8", "Yes, it works with a battery.": "2ecb5cda55", "That is fine. How much is it?": "36634f4b5e"});
    Object.assign(AUDIO_MAP, {"I want a stapler for my desk.": "3ee848ced8", "Do you need a big one?": "1b8359ceda", "No, a small one. Do you have staples?": "693e05b484", "Yes, there is a box of staples.": "094c8e6f03", "That is great. How much is it?": "df3c5430d9", "It is fifteen pounds.": "660734076e"});
    Object.assign(AUDIO_MAP, {"I need a ruler for school.": "c5d0f523a4", "How long should it be?": "a6a964d494", "Thirty centimeters. Is it plastic?": "92c4680f33", "Yes, it is clear plastic.": "0fc5d66571", "It is five pounds.": "4bdc41b421"});
    Object.assign(AUDIO_MAP, {"I am looking for scissors.": "66640c2557", "Do you need them for paper?": "3ef9cec860", "Yes, for paper. Are they sharp?": "34b25bb0e2", "Yes, they cut very well.": "0bea9bdea3", "They are ten pounds.": "0233064db9", "Good. I will take them.": "5e62b9ab4b"});
    Object.assign(AUDIO_MAP, {"I need two erasers.": "be60258995", "What color do you want?": "631df1690e", "White, please. Are they soft?": "78358b4733", "They are six pounds.": "4888900a57"});
    Object.assign(AUDIO_MAP, {"I want a box of pencils.": "781d8507d2", "How many pencils do you need?": "5516f38239", "Twelve, please. Are they dark?": "e4cd39ad3a", "Yes, they are very dark.": "98de060a7d", "They are eight pounds.": "3ad4292d35"});
    Object.assign(AUDIO_MAP, {"I want a wall clock.": "6eecaf2d98", "Do you want a big one?": "6ebd5c1f41", "Yes, a big one. Does it need a battery?": "b608800bbf", "Yes, it needs one battery.": "7e1b75527a", "It is ninety pounds.": "cc0183f29c"});
    Object.assign(AUDIO_MAP, {"I need a broom.": "51aa4e5838", "Do you want a long one?": "9403c8f62e", "Yes, a long one. Is it strong?": "dbf67d591b", "Yes, it is very strong.": "4318473133", "It is twenty-five pounds.": "50f70c3b6e"});
    Object.assign(AUDIO_MAP, {"I am looking for a bucket.": "cc86e026b1", "Yes, a big one. Do you have a red one?": "fbf1f6dd21", "Yes, we have a red one.": "e639db14ee"});
    Object.assign(AUDIO_MAP, {"I need a lamp for my desk.": "5b9f9d64d6", "Yes, a small one. Is the light bright?": "16726677d4", "Yes, it is very bright.": "b2cc3cfd9b", "It is forty pounds.": "a5cfbe9f9b"});
    Object.assign(AUDIO_MAP, {"I need a mat for my door.": "d3cbc48528", "What size do you want?": "1fce3ad7f1", "A small one. Do you have a gray one?": "6a8522c1d2", "Yes, we have a gray one.": "64fbea13a0"});
    Object.assign(AUDIO_MAP, {"I want a mirror for the hall.": "f970980e61", "A large one. Does it have a frame?": "408605a00e", "Yes, it has a wooden frame.": "e02bfe1a9b", "It is one hundred and fifty pounds.": "f2d63703ec"});
    Object.assign(AUDIO_MAP, {"I need a laundry basket.": "8a6ddc70b8", "A big one. Does it have a lid?": "11631225ae", "Yes, it has a lid.": "bbe48eac6f", "It is seventy pounds.": "e82b122007"});
    Object.assign(AUDIO_MAP, {"I need ten hangers.": "3eeaf71c4a", "Do you want wooden ones?": "c17bfbbb91", "No, plastic ones. Are they strong?": "3b885891a5", "Yes, they are very strong.": "3997494198", "They are twenty pounds.": "ffe107a657"});
    Object.assign(AUDIO_MAP, {"I need a sponge for the dishes.": "75f6ed7382", "Do you want a soft one?": "6c1863635d", "Yes, a soft one. Is it big?": "5056c509c5", "Yes, it is quite big.": "fe33fbd313", "It is four pounds.": "8ba3ba2022"});
    Object.assign(AUDIO_MAP, {"I want a tablecloth for the dining table.": "b982b67eda", "Which color do you like?": "0e2d3df9e6", "White, please. Is it long enough?": "b24860811c", "Yes, it fits a big table.": "7fda5298d9", "That is perfect. How much is it?": "2909a7526b"});
    Object.assign(AUDIO_MAP, {"I am looking for a cooking pot.": "181b3ff723", "Yes, the lid is included.": "a7ff4dd915"});
    Object.assign(AUDIO_MAP, {"Welcome. What are you looking for today?": "8eadd0ccc2", "I need six plates for dinner.": "3c507ed423", "These white plates are very popular.": "9ca0d37798", "They look nice. Are they strong?": "689d33a2ac", "Yes, they do not break easily.": "14e88ed766", "Can I see a bigger size too?": "e4774e9897", "Of course. Here is a large plate.": "ecdd0f1df2", "Thank you. I will take six.": "b66d3ea178"});
    Object.assign(AUDIO_MAP, {"I want four mugs for tea.": "344abb8c83", "We have blue mugs and green mugs.": "88de5dee42", "I like the blue ones. Are they new?": "5c33a3e1d8", "Yes, they came this morning.": "01a698690d", "Do they have handles?": "1f9cd508a2", "Yes, every mug has a handle.": "6166f4871b", "Perfect. I will buy four.": "cd819b4f1a"});
    Object.assign(AUDIO_MAP, {"Hello. What do you need today?": "760e5ce4f1", "I need a set of spoons and forks.": "a76df2d74c", "This set has twelve pieces.": "11f409db9f", "Are they made of steel?": "bd819ac46b", "Yes, and they do not rust.": "09f4a855e7", "Can you show me a smaller set?": "75aed2756f", "Sure. This one has six pieces.": "90efa15e07", "That is enough. I will take it.": "db1c94dc91"});
    Object.assign(AUDIO_MAP, {"Good morning. How can I help?": "07da74aabb", "I would like a teapot, please.": "02aaacee65", "This glass teapot is on sale today.": "d95a7045af", "Is it big enough for four cups?": "0ddfe66215", "Yes, it holds about one liter.": "37dedc1538", "Does it come with a small filter?": "27b3e11bd6", "Yes, the filter is inside.": "c9734aaaa1", "Nice. I will pay now.": "947aa07e17"});
    Object.assign(AUDIO_MAP, {"I need a cutting board for vegetables.": "31b4f0aefa", "This wooden board is very good.": "e01b1f86a2", "It looks heavy. Is it easy to wash?": "a3e4125685", "Yes, just use water and soap.": "bcaf092261", "Do you have a thinner one?": "a461b10384", "Yes, here is a thin plastic one.": "64f29c95d1", "Great. I will take this one.": "28382976a1"});
    Object.assign(AUDIO_MAP, {"Yes, I need a can opener.": "2ece8a6d1d", "This one is simple and cheap.": "7b6b860e46", "Is it easy to use?": "2c9afa8d57", "Yes, you just turn the handle.": "0e01df5de4", "How long does it last?": "b504e51cd5", "It lasts for many years.": "c33f1b452b", "Good. I will buy two.": "c67830635c"});
    Object.assign(AUDIO_MAP, {"Good evening. What can I show you?": "c8c15dcb29", "I want a grater for cheese.": "5a05f38105", "This metal grater has two sides.": "eab7eb1fdc", "What is the small side for?": "cc62354244", "It is for thin pieces of cheese.": "64d21bb8b1", "And the big side is for carrots?": "5ff0e4b643", "Exactly. You can use both sides.": "7329321dac"});
    Object.assign(AUDIO_MAP, {"Hello. Is there anything you need?": "e160d741bf", "I am looking for a colander for pasta.": "7007c29184", "This steel colander is a good choice.": "24cd03457a", "Does it have two handles?": "340173e076", "Yes, so it is easy to carry.": "935aa4c9f2", "Is it safe with hot water?": "c219e24c42", "Yes, it is made for that.": "69bdd391b7", "Perfect. I will take it.": "a71a258c38"});
    Object.assign(AUDIO_MAP, {"Good afternoon. What are you after?": "976ce379e1", "I need a baking tray for the oven.": "ac65844c70", "This one is large and flat.": "967cd07afd", "Will it fit in a small oven?": "e8a0d0104e", "I am not sure. Please measure it.": "649571dedc", "Do you have a medium size?": "4396f3c3e7", "Yes, this one is medium.": "8c7db0f760", "Great. I will buy it.": "3e0781b7c4"});
    Object.assign(AUDIO_MAP, {"Hello, my friend. How can I help you?": "9d0c50dd1a", "I want a ladle for soup.": "75abd16f6c", "This ladle is long and light.": "9feb1d6967", "Is the handle made of plastic?": "ce7eb40d24", "No, it is made of steel.": "879932916c", "Will it get hot in the pot?": "478c93d47b", "A little, but the handle is long.": "1345471ae8"});
    Object.assign(AUDIO_MAP, {"Good morning. Can I help you find something?": "99a644577e", "I need a spatula for eggs.": "c0816afd84", "This spatula is made of wood.": "c957c41cad", "Will it scratch my pan?": "260334be95", "No, wood is soft and safe.": "8ae751a435", "Good. Is it easy to clean?": "a59837fbf1", "Yes, just wash it with soap.": "677c6c8dd2", "Okay. I will buy two.": "db1331f9bd"});
    Object.assign(AUDIO_MAP, {"Hi. What are you looking for today?": "32048833d5", "I want a whisk for cakes.": "4076183e60", "This whisk is small but strong.": "a72ac043ef", "Is there a bigger one?": "f940717700", "Yes, this one is bigger.": "2b764bf39a", "That is fair. I will take it.": "246fd78194"});
    Object.assign(AUDIO_MAP, {"Welcome to our shop. What do you need?": "070e967f99", "I need a peeler for potatoes.": "7b0d079719", "This peeler is easy to hold.": "cb4a9950e4", "Is the blade sharp?": "9fb1edba0f", "Yes, so please be careful.": "09cd6d2344", "I will. Does it have a cover?": "56680bab25", "Yes, a small plastic cover.": "c17de8f5df"});
    Object.assign(AUDIO_MAP, {"Good evening. Are you looking for anything?": "07c6a643eb", "I am looking for kitchen tongs.": "1d7417440b", "These tongs are good for salad.": "bf3c7303e3", "Can they hold hot food too?": "efc407b208", "Yes, they are made of steel.": "eefeb7458f", "Are they easy to open and close?": "8a7de19b66", "Yes, just press and release.": "e877d08aa2", "Great. I will buy them.": "c7721a2c58"});
    Object.assign(AUDIO_MAP, {"Good morning. What would you like today?": "003d14ba84", "I would like a rolling pin.": "983ecb9bb9", "This wooden one is very popular.": "5d8b7f08a7", "How long is it?": "99dad87903", "It is about forty centimeters.": "b9a56759f3", "That is a good size for dough.": "75c1834bc9", "Exactly. Would you like to buy it?": "625997bc62", "Yes, please. I will pay now.": "72da6d8e5c"});
    Object.assign(AUDIO_MAP, {"Hello. Do you need any help?": "28abfe3b93", "I want oven gloves, please.": "53f7370207", "These gloves are thick and soft.": "7560a3ddb5", "Do they protect my hands?": "222b28facf", "Yes, they are made for hot pots.": "21799b800d", "Do you have a pair in gray?": "e3540808cc", "Yes, here is a gray pair.": "08eef9adca", "Wonderful. I will take them.": "97f27f8db8"});
    Object.assign(AUDIO_MAP, {"Good afternoon. How may I help you?": "8e167db6b2", "I need an apron for cooking.": "d6381939fb", "This apron is long and clean.": "dd0a1bed80", "Is it easy to wash?": "c093387912", "Yes, you can wash it at home.": "ef2a338bfc", "Does it come in a bigger size?": "7be0b7b1fc", "Yes, here is a larger one.": "36018591b4", "Thank you. I will take it.": "c174bb00e1"});
    Object.assign(AUDIO_MAP, {"I want a kitchen scale for baking.": "39103e00e1", "This digital scale is very accurate.": "bedfa46c19", "Does it use batteries?": "5f336f775b", "Yes, and two batteries are included.": "87fee5c82f", "Can it weigh up to five kilos?": "ac6916b1f5", "Yes, five kilos is the maximum.": "901a0e480b", "Good. I will buy it.": "e5343b9a7e"});
    Object.assign(AUDIO_MAP, {"Welcome. Can I show you something?": "fcb2e21353", "I need a rack for my dishes.": "c41a85745e", "This rack is made of metal.": "313e0a983c", "Will it fit next to my sink?": "778729c0b2", "It is quite narrow, so yes.": "d541bcc0e6", "Does it have a tray for water?": "d38ab9f23c", "Yes, the tray is under it.": "41e8c7bc54"});
    Object.assign(AUDIO_MAP, {"Hello. Are you looking for anything special?": "70d2f7969d", "I need a trash bin for the kitchen.": "e0e234f63a", "This one has a lid with a pedal.": "32bcfbd134", "Is it easy to open?": "1173ebf1f4", "Yes, you just press with your foot.": "a587169cba", "How big is it?": "411ad64f6d", "It holds about twenty liters.": "097aeba470", "That is perfect. I will take it.": "9bb258cd87"});
    Object.assign(AUDIO_MAP, {"Good morning. What do you need today?": "29c92ceca2", "I want a box for my lunch.": "905fef9829", "This plastic box has two parts.": "e82e0d29a2", "Is it safe for food?": "58235705b5", "Yes, it is made for food only.": "69a79f629f", "Does the lid close tightly?": "61018c7173", "Yes, it closes very well.": "211315f637", "Excellent. I will take it.": "66aab86a12"});
    Object.assign(AUDIO_MAP, {"Hello. Can I help you with anything?": "3ad7644204", "I am looking for a water bottle.": "4a6c3132df", "This bottle keeps water cold.": "2059972acd", "How many hours does it keep it cold?": "8edc752b57", "It keeps it cold for ten hours.": "52b4c75d47", "That is great. Is it heavy?": "9908012c78", "Good. I will buy one.": "bb79d1e306"});
    Object.assign(AUDIO_MAP, {"Hello. What are you looking for today?": "e08c5e8fb2", "I need a thermos for tea.": "52e9eec7b2", "This thermos holds one liter.": "367f611c3f", "Does it keep tea hot?": "36ce1dd372", "Yes, it stays hot for twelve hours.": "21ff152f73"});
    Object.assign(AUDIO_MAP, {"I want a padlock for my cabinet.": "8df76c2dc2", "This padlock comes with two keys.": "070ef9ae64", "Is it strong?": "2b4e42f467", "Yes, it is made of steel.": "a438d1d9db"});
    Object.assign(AUDIO_MAP, {"I need a dustpan, please.": "af3a5836a4", "This dustpan comes with a small brush.": "2f4f57ea5e", "Is the handle long?": "b1b540c313", "Yes, the handle is long.": "8bbe213186"});
    Object.assign(AUDIO_MAP, {"I would like some clothespins.": "5695e539e5", "We have wooden clothespins.": "236ee906ef", "How many are in a pack?": "9e8d797581", "There are twenty in a pack.": "6466b22a08"});
    Object.assign(AUDIO_MAP, {"I need a shoe rack for my door.": "dd04e34513", "This shoe rack holds six pairs.": "7f2fcfd443", "Is it easy to put together?": "fa619fc698", "Yes, it is very easy.": "3a2375da44"});
    Object.assign(AUDIO_MAP, {"I want a key holder for the wall.": "ebea1185b6", "This key holder has five hooks.": "eb35a0da47", "Is it made of wood?": "eeb65941a7", "Yes, it is made of wood.": "ee2b031129"});
    Object.assign(AUDIO_MAP, {"Hello. How can I help?": "2593879883", "I am looking for a soap dish.": "7b64cbb6bd", "This soap dish is made of plastic.": "9a1e94e1c3", "Does it have holes for water?": "1fd4565fd2", "Yes, the water goes out easily.": "20e4ab375e"});
    Object.assign(AUDIO_MAP, {"I need a toothbrush holder.": "8552a70f17", "This holder fits four toothbrushes.": "8fe1964a2d", "Does it stick to the wall?": "1334e7d34e", "Yes, it has a strong sticker.": "e067abcf66"});
    Object.assign(AUDIO_MAP, {"I would like a tissue box.": "d56cc21724", "This box is made of wood.": "b41a9e9d2b", "Is it big enough for a large pack?": "dc2cd15c33", "Yes, a large pack fits easily.": "2e269341c7"});
    Object.assign(AUDIO_MAP, {"Hello. May I help you?": "e50c0692c9", "I am looking for a fruit bowl.": "f5a1dfdd4a", "This bowl is made of glass.": "e8d98fd654", "Is it easy to clean?": "44d36276cf", "Yes, you can wash it with water.": "cf433e25b1"});
    Object.assign(AUDIO_MAP, {"Hello. How can I help you today?": "25a7dcb783", "I want a salt shaker, please.": "59c658dd75", "This shaker has a small lid.": "80fb6ca58c", "Is it easy to fill?": "b830ceb081", "Yes, the lid opens easily.": "57809b4cd8", "It is twelve pounds.": "10e8742fc9"});
    Object.assign(AUDIO_MAP, {"I want a mop, please.": "56cb4dced1", "This mop has a long handle.": "149e5edf3e", "Can I wash the head?": "19d09dff66"});
    Object.assign(AUDIO_MAP, {"I want an ironing board, please.": "0487aa0569", "This board is light and folds flat.": "54a1c9f630", "Can I change the height?": "99b19111a6", "Yes, it has three heights.": "4d54a2f7e3"});
    Object.assign(AUDIO_MAP, {"I want laundry powder, please.": "92097391b3", "This box is two kilos.": "fdd409ed4c", "Do you have a smaller box?": "6c63667ad0", "Yes, this one is one kilo.": "52f903e443"});
    Object.assign(AUDIO_MAP, {"I want a hairbrush, please.": "bdcbbcad84", "This brush is made of wood.": "ca645e2f58", "Do you have a plastic one?": "db5cc84056", "Yes, this one is plastic.": "82035231b6"});
    Object.assign(AUDIO_MAP, {"I want a nail clipper, please.": "ec5be355b4", "This clipper is small and sharp.": "07b029dc74", "Does it come with a cover?": "05eddd85bf", "Yes, it comes with a cover.": "c4b9742c79"});
    Object.assign(AUDIO_MAP, {"I want a pencil sharpener, please.": "c0be4e20f4", "This sharpener is made of metal.": "fe9802fcae", "Does it have a box?": "507e2222af", "Yes, shavings go into the box.": "7ac7dbfb7f"});
    Object.assign(AUDIO_MAP, {"I want a paper folder, please.": "6f970671fe", "This folder is blue.": "6f08ccb5cd", "Do you have a red one?": "6e5551c36c", "It is ten pounds.": "5253697116"});
    Object.assign(AUDIO_MAP, {"I want a marker pen, please.": "102bf8a100", "This marker is black.": "91d4d1d804", "Does it wash off?": "9a88436290", "No, the ink is permanent.": "ecf496751b", "It is eight pounds.": "88411bda46"});
    Object.assign(AUDIO_MAP, {"I want some envelopes, please.": "644308c63c", "This pack has fifty envelopes.": "46f6a1eb24", "Do you have a smaller pack?": "3b6fe62113", "Yes, this pack has ten.": "58fd34cde1", "It is six pounds.": "021d8c6fa3"});
    Object.assign(AUDIO_MAP, {"I want some tape, please.": "f7bbdf0f75", "This tape is clear.": "b13b99bcf1"});
    Object.assign(AUDIO_MAP, {"I want a pencil case, please.": "3c28bb1002", "This case has a zipper.": "0315fcad73", "Is it big enough for ten pens?": "e3e86c0999", "Yes, it holds many pens.": "735aa3f2af", "It is fourteen pounds.": "c437bdffa2"});
    Object.assign(AUDIO_MAP, {"I want some paper clips, please.": "6aaa85e092", "This box has one hundred clips.": "6e5a54e8db", "Are they big or small?": "69e2014933", "They are small.": "411edd835b", "It is three pounds.": "88fd4c92c1"});
    Object.assign(AUDIO_MAP, {"I want a highlighter, please.": "90ffd752c7", "This highlighter is yellow.": "5679e449a3", "Do you have a green one?": "95e8f363b3", "Yes, we have a green one.": "044a7f3aa0", "It is seven pounds.": "cba8c00fbf"});
    Object.assign(AUDIO_MAP, {"I want a small notepad, please.": "8c161e5925", "This notepad has fifty pages.": "1ba860fed6", "Are the pages lined?": "e57a3cf7f6", "Yes, every page is lined.": "d5ed45da6d", "It is nine pounds.": "c14e5cc41f"});
    Object.assign(AUDIO_MAP, {"I want a small whiteboard, please.": "fb1885fb57", "This board comes with a marker.": "16dcb38a0a", "Can I erase it easily?": "a78669c8f8", "Yes, you can wipe it with a cloth.": "ebfb3d5077"});
    Object.assign(AUDIO_MAP, {"I want a clipboard, please.": "229c183039", "This clipboard is made of plastic.": "c209d70b25", "It is eleven pounds.": "46aabb75db"});
    Object.assign(AUDIO_MAP, {"I want a diary, please.": "a9f48a1a9b", "This diary has a red cover.": "f972bf7bbf", "Do you have a black one?": "1ce4438446", "Yes, we have a black one.": "5d74b025f9"});
    Object.assign(AUDIO_MAP, {"I want a bookmark, please.": "74d0df7f0a", "This bookmark is made of paper.": "0a70470b82", "Do you have a metal one?": "186bfb7588", "Yes, we have a metal one.": "12ebb809c4"});
    Object.assign(AUDIO_MAP, {"I want a glue stick, please.": "249052359a", "This glue stick is big.": "59ebc1b11d", "Does it dry fast?": "c527cdf770", "Yes, it dries in one minute.": "73e8654cc3"});
    Object.assign(AUDIO_MAP, {"I want a hole punch, please.": "947dce412d", "This punch makes two holes.": "ef8f954fe2", "How many pages can it punch?": "56629232c3", "It can punch ten pages.": "d455b343d1"});
    Object.assign(AUDIO_MAP, {"I want a small paper shredder, please.": "45d0502af1", "This shredder is quiet.": "466a5882dc", "Does it need a bag?": "b75156e71b", "Yes, it has a basket inside.": "f1da783d38"});
    Object.assign(AUDIO_MAP, {"I want a ring binder, please.": "5c3663646c", "This binder has four rings.": "36e3d45268", "Can it hold many pages?": "9688e7ac7a", "Yes, it holds two hundred pages.": "13bf1103b1", "It is eighteen pounds.": "d9cfde3160"});
    Object.assign(AUDIO_MAP, {"I want some study cards, please.": "2a41ae007d", "This pack has one hundred cards.": "96a32af7f4", "Are they lined or plain?": "0c4283fd70", "They are plain.": "916e1b95c0"});
    Object.assign(AUDIO_MAP, {"I want a pen holder, please.": "6f204e3322", "This holder is made of wood.": "ebdc79eb40", "Does it have a drawer?": "f02c5cb4e4", "Yes, it has a small drawer.": "a5581be29c"});
    Object.assign(AUDIO_MAP, {"I want a paper tray, please.": "58c84a38b2", "This tray has three levels.": "790f3c13ca", "Can I put them on top of each other?": "8aff1f9d70", "Yes, they stack easily.": "c654532c97"});
    Object.assign(AUDIO_MAP, {"I want a planner, please.": "e359117468", "This planner has a page for every day.": "c421eb12a2", "Can I write my plans in it?": "6c1e246a80", "Yes, there is space for notes.": "dd734f6f07"});
    Object.assign(AUDIO_MAP, {"I want labels, please.": "cb13fec1a2", "These labels are small and white.": "67e7f4c617", "Can I write names on them?": "ec6eb0aad4", "Yes, and they stick well.": "f89c428649"});
    Object.assign(AUDIO_MAP, {"I want rubber bands, please.": "1fb45b3bc9", "These rubber bands come in a bag.": "334d5d4e64", "Are they strong enough for papers?": "5a73d8a1c9", "Yes, they hold papers well.": "8d55a39103"});
    Object.assign(AUDIO_MAP, {"I want push pins, please.": "b61fe7cab9", "These push pins have red and blue tops.": "b29673c6ae", "Can I use them on a wall board?": "aa96809684", "Yes, they are easy to push in.": "5a944b1ec4"});
    Object.assign(AUDIO_MAP, {"I want magnets, please.": "d8ebb961c4", "These magnets are round and small.": "f9237959ff", "Do they stick to metal?": "ad88331e3c", "Yes, they hold on tight.": "706d46237c"});
    Object.assign(AUDIO_MAP, {"I want colored pencils, please.": "d0dc3b6b47", "This box has twelve colors.": "4f6574dd57", "Are they good for drawing?": "6423604fbe", "Yes, the colors are bright.": "16f6fd571c"});
    Object.assign(AUDIO_MAP, {"I want a sketchbook, please.": "6696b0a0a4", "This sketchbook has thick pages.": "cbfc918160", "Can I draw with a pen on them?": "5e73fff907", "Yes, the paper is smooth.": "c1a770479b"});
    Object.assign(AUDIO_MAP, {"I want a paintbrush, please.": "f110fb2deb", "This paintbrush has soft hair.": "a6dbb0cf64", "Is it good for small details?": "fbe84c47b5", "Yes, the tip is thin.": "e4fef23d38"});
    Object.assign(AUDIO_MAP, {"I want watercolors, please.": "16741bf6ba", "This set has eight colors and a brush.": "30b77ad4ca", "Do I need water to use them?": "d645ae954b", "Yes, just a little water.": "3067adff6f"});
    Object.assign(AUDIO_MAP, {"I want a palette, please.": "3c30518cf8", "This palette has ten small wells.": "6a33ad93c8", "Can I mix colors in it?": "51bf6ec975", "Yes, and it is easy to clean.": "11d3e66d21"});
    Object.assign(AUDIO_MAP, {"I want crayons, please.": "ccedd41892", "These crayons are thick and short.": "d5e942117a", "Are they safe for children?": "3d0b420c97", "Yes, they are not dangerous.": "dc8aa6cafe"});
    Object.assign(AUDIO_MAP, {"I want a protractor, please.": "d542d99a54", "This protractor is clear and flat.": "a5aeeca8f8", "Can I measure angles with it?": "888f4460dc", "Yes, the numbers are easy to read.": "0dbd2c49c8"});
    Object.assign(AUDIO_MAP, {"I want a drawing compass, please.": "56468bf4e8", "This compass is made of metal.": "b7dc7147f1", "Can I draw a circle with it?": "0d39a1880f", "Yes, put the sharp end on the paper.": "28bd94fa7b"});
    Object.assign(AUDIO_MAP, {"I want graph paper, please.": "776db89765", "This graph paper has small squares.": "5182aa1da0", "Is it good for drawing lines?": "b3307a54d9", "Yes, the lines are straight.": "6f84fce05a"});
    Object.assign(AUDIO_MAP, {"I want tracing paper, please.": "0f6a9f34dc", "This tracing paper is thin and clear.": "45be3b8402", "Can I see a picture through it?": "37d8678661", "Yes, then you can copy the lines.": "a7e3a25399"});
    Object.assign(AUDIO_MAP, {"I want an ink pad, please.": "267d976220", "This ink pad is blue.": "f17399080b", "Can I use it with my stamp?": "5738de6600", "Yes, press the stamp on it first.": "b555901d7f"});
    Object.assign(AUDIO_MAP, {"I want laminating pouches, please.": "7d9ca0d9dd", "These pouches are for A4 paper.": "f019e628ab", "Do they keep papers clean?": "61ac1f79c5", "Yes, and they protect from water.": "047dc9742d"});
    Object.assign(AUDIO_MAP, {"I want file dividers, please.": "670d991fe6", "This set has five colored dividers.": "4187f653cb", "Can I write on the tabs?": "4e21eef137", "Yes, there is a space for names.": "90692f6adc"});
    Object.assign(AUDIO_MAP, {"I want correction tape, please.": "84a0906eb3", "This correction tape is white.": "742ab7c231", "Can I write over it?": "3e6466603b", "Yes, you can use it now.": "6400a79530"});
    Object.assign(AUDIO_MAP, {"I want a desk mat, please.": "e20358c1cb", "This desk mat is big and soft.": "6029968204", "Will it protect my desk?": "b54d631714", "Yes, it does not slide.": "96d6919a70"});
    Object.assign(AUDIO_MAP, {"I want bookends, please.": "d864591229", "These bookends are made of metal.": "62549eeb52", "Can they hold heavy books?": "d7dd25feb4"});
    Object.assign(AUDIO_MAP, {"I want a desk organizer, please.": "8b643ce899", "This organizer has four small boxes.": "b10e66b4da", "Can I put my pens and clips in it?": "b647f39bac", "Yes, everything has its own place.": "3449dd8c02"});
    Object.assign(AUDIO_MAP, {"I want a wall calendar, please.": "7cbe1b2388", "This calendar has one page for each month.": "42b65a9f2a", "Is there space to write notes?": "1a973c0eba", "Yes, every day has a small box.": "33d369edd1"});
    Object.assign(AUDIO_MAP, {"I want a pen refill, please.": "d62e262c3f", "This refill is blue.": "877289fd9b", "Does it fit my pen?": "e5795cb339", "Yes, it fits most pens.": "eb885c4fd4"});
    Object.assign(AUDIO_MAP, {"I want wrapping paper, please.": "7076bdccc8", "This wrapping paper has small stars.": "f60e4f25cc", "Is it big enough for a box?": "2ebcf40481", "Yes, you can cover a large box.": "c6143f7742"});
    Object.assign(AUDIO_MAP, {"I want greeting cards, please.": "a2c76e1f20", "These cards come with envelopes.": "56af0eeda3", "Is the inside empty?": "79563658c3", "Yes, you can write your own words.": "6842b6ddc7"});
    Object.assign(AUDIO_MAP, {"I want page flags, please.": "7a0272c65f", "These flags are thin and colorful.": "4e140f8c89", "Can I stick them on a page?": "66020acdf3", "Yes, and you can move them.": "0ab403705d"});
    Object.assign(AUDIO_MAP, {"I want a gift ribbon, please.": "fbdc817b2c", "This ribbon is red and shiny.": "2e62226158", "Is it long enough for a big box?": "4bae01cd90", "Yes, it is two meters long.": "0494752def"});
    Object.assign(AUDIO_MAP, {"I want a lanyard, please.": "e8a1b7c6d8", "This lanyard is blue and soft.": "c35e32a668", "Can I hang a card on it?": "d0b2b2cbc8", "Yes, it has a small clip.": "d51122ac49"});
    Object.assign(AUDIO_MAP, {"I want a keychain, please.": "56df73fbb2", "This keychain is small and strong.": "48846679cc", "Can I put my keys on it?": "6ff472e2bb", "Yes, it has a metal ring.": "8778cb49fb"});
    Object.assign(AUDIO_MAP, {"I want a name tag, please.": "d2e07da6be", "This name tag is white and clean.": "4f51bf4379", "Can I write my name on it?": "854b7819e4", "Yes, it has a small pin.": "7a54b05c9a"});
    Object.assign(AUDIO_MAP, {"I want a photo album, please.": "5de01352f0", "This album is big and green.": "a6834e1e27", "Can I put many photos in it?": "fe5d27dc0e", "Yes, it has fifty pages.": "2d25872b1d"});
    Object.assign(AUDIO_MAP, {"I want a small globe, please.": "2fddc0e0b1", "This globe is round and blue.": "bd023c87a0", "Can I turn it with my hand?": "c3be642db3", "Yes, it turns slowly.": "322c2e7c9f"});
    Object.assign(AUDIO_MAP, {"I want a magnifying glass, please.": "b49b3d1927", "This glass is round and clear.": "2de1bb61b6", "Can I read small words with it?": "6dbf24a8ad", "Yes, it makes them bigger.": "e20d4e615d"});
    Object.assign(AUDIO_MAP, {"I want some stickers, please.": "80df813e1f", "These stickers are small and shiny.": "16a7532be0", "Can I put them on my notebook?": "e17f7d8c83", "Yes, they stay on well.": "2ff2157a50"});
    Object.assign(AUDIO_MAP, {"I want a flash drive, please.": "70fa4b7a41", "This flash drive is small and black.": "62842964d5", "Can I save my files on it?": "9a76ba5d61", "Yes, it holds many files.": "6d507895bb"});
    Object.assign(AUDIO_MAP, {"I want a mouse pad, please.": "9d3396ed72", "This mouse pad is flat and soft.": "4a6e607440", "Can I use it on my desk?": "f4f7853f92"});
    Object.assign(AUDIO_MAP, {"I want a phone stand, please.": "5e0a38e2d1", "This stand is light and strong.": "7598683867", "Can I put my phone on it?": "544ac2aab7", "Yes, it holds the phone well.": "e4751d4b78"});
    Object.assign(AUDIO_MAP, {"I want a webcam, please.": "7002c94d47", "This webcam is small and light.": "974cb3b781", "Can I put it on my screen?": "1c05825dcd", "Yes, it has a clip.": "2d70ba76de"});
    Object.assign(AUDIO_MAP, {"I want a laptop sleeve, please.": "0e9825226d", "This sleeve is gray and thick.": "c1fe23635f", "Will my laptop fit in it?": "ea91daa98a", "Yes, it fits a small laptop.": "3021663f6c"});
    Object.assign(AUDIO_MAP, {"I want a screen cloth, please.": "9b31a4e61a", "This cloth is soft and dry.": "4253b0711b", "Can I clean my screen with it?": "6ffb795056", "Yes, it does not scratch.": "0b9eb552aa"});
    Object.assign(AUDIO_MAP, {"I want a stress ball, please.": "255116de6f", "This ball is soft and round.": "30986ad2a7", "Can I squeeze it with my hand?": "225f1edc82", "Yes, it goes back to its shape.": "b345c20220"});
    Object.assign(AUDIO_MAP, {"I want a desk clock, please.": "094bd3fa7b", "This clock is small and quiet.": "45ea723c7b", "Can I read the numbers easily?": "3078eafe3a", "Yes, the numbers are big.": "25256a0323", "It is thirty-five pounds.": "d46f14aaae"});
    Object.assign(AUDIO_MAP, {"I want a pocket mirror, please.": "fde22261bb", "This mirror is small and round.": "ff0810c05f", "Can I carry it in my pocket?": "d749ab7417", "Yes, it is very light.": "bde1a11b82", "It is thirteen pounds.": "5c138ae60c"});
    Object.assign(AUDIO_MAP, {"I want a tape measure, please.": "5b218b5d68", "This tape is yellow and long.": "d30d57b7b4", "Can I measure a table with it?": "97455b5f2a", "Yes, it is three meters long.": "2f526bd42e", "It is sixteen pounds.": "5e7bcfe5b9"});
    Object.assign(AUDIO_MAP, {"I want a book cover, please.": "80884aebff", "This cover is clear and strong.": "471ad809cf", "Can I use it for my big book?": "a45cfe895b", "Yes, it fits big books.": "6a74d24fb2"});
    Object.assign(AUDIO_MAP, {"I want a cork board, please.": "44f1887b3b", "This board is brown and light.": "91c8bd5d7d", "Can I pin papers on it?": "d0051e3927", "Yes, pins go in easily.": "6fbc03f195"});
    Object.assign(AUDIO_MAP, {"I want a paper cutter, please.": "7ccfb950c7", "This cutter is small and blue.": "50a6286da1", "Can I cut thick paper with it?": "f987d17a70", "Yes, it cuts straight lines.": "b25edeef5b"});
    Object.assign(AUDIO_MAP, {"I want a fountain pen, please.": "cec4853c31", "This pen is black and heavy.": "ab0954af9e", "Can I use blue ink in it?": "81ee52a832", "Yes, you can change the ink.": "98ec2708ad", "It is forty-five pounds.": "a8960bce2f"});
    Object.assign(AUDIO_MAP, {"I want a book stand, please.": "d39d257753", "This stand is wooden and wide.": "5524d1ff64", "Can I read a big book on it?": "e9e43d6509", "Yes, it holds the pages open.": "2190d9cfdb", "It is twenty-six pounds.": "ff9e4ca348"});
    Object.assign(AUDIO_MAP, {"I want a paperweight, please.": "51ad6df376", "This paperweight is round and clear.": "6afb7ee552", "Can it hold my papers down?": "f2210ef2e4", "Yes, it is heavy enough.": "918be208c1", "It is twenty-one pounds.": "8c51e0f919"});
    Object.assign(AUDIO_MAP, {"I want a letter opener, please.": "921b9ddab5", "This opener is thin and silver.": "efbbf4b1f0", "Can I open envelopes with it?": "c06bbba9b2", "Yes, it opens them easily.": "78413fad44", "It is seventeen pounds.": "9c4da8defb"});
    Object.assign(AUDIO_MAP, {"I want a cup coaster, please.": "f84d65a991", "This coaster is round and soft.": "1da7a77c5c", "Can I put my cup on it?": "912d2fa6ff", "Yes, it keeps the desk clean.": "5305013e6e"});
    Object.assign(AUDIO_MAP, {"I want a small wastebasket, please.": "14a5f8b365", "This basket is gray and light.": "d5f7391af4", "Can I put it under my desk?": "ee0e1e566b", "Yes, it is not tall.": "547dbb7d70"});
    Object.assign(AUDIO_MAP, {"I want a desk calendar, please.": "8d4186be69", "This calendar is small and white.": "c9dc21fe60", "Can I write notes on it?": "e3a1228c8d", "Yes, each day has a space.": "0ff22a9532", "It is nineteen pounds.": "77dc3dc491"});
    Object.assign(AUDIO_MAP, {"I want a tape dispenser, please.": "72d6a027a3", "This dispenser is heavy and black.": "4b66202617", "Can I cut the tape with one hand?": "fc39ca3ec5", "Yes, it has a cutter.": "9140bfd609", "It is twenty-two pounds.": "978694e1d5"});
    Object.assign(AUDIO_MAP, {"I want a bottle of ink, please.": "0b234e3d09", "We have black ink and blue ink.": "d595af71b5", "I want black ink for my fountain pen.": "13fcb0dfd2", "This bottle is fifty millilitres.": "60eacfdf6e", "Does the ink dry fast?": "841248e5b8", "Yes, it dries in seconds.": "78cc7aa3aa"});
    Object.assign(AUDIO_MAP, {"I want a mouse for my computer, please.": "f84a7e3fb6", "This one is wireless.": "9a528c4986", "Does it work with any laptop?": "8cc242c2ae", "Yes, it works with any laptop.": "966631e4eb"});
    Object.assign(AUDIO_MAP, {"I want a power strip, please.": "64f871601f", "This one has six sockets.": "54a0cb51fb", "Is the cable long?": "ed2edd1b03", "Yes, the cable is two metres.": "b4bba5fb28"});
    Object.assign(AUDIO_MAP, {"I want a small fan for my desk, please.": "829141061c", "This fan has three speeds.": "72aee7510d", "Is it quiet?": "0b7c05a4da"});
    Object.assign(AUDIO_MAP, {"I want a business card holder, please.": "d593c9bced", "This one is brown leather.": "0a045ad96b", "How many cards does it hold?": "c23b81a4af", "It holds twenty cards.": "a28ffae8ee"});
    Object.assign(AUDIO_MAP, {"I want a staple remover, please.": "d49c8b3c32", "We have two sizes.": "08f3d0e5b8", "I want the small one, please.": "89df98cc37"});
    Object.assign(AUDIO_MAP, {"I want a magazine file, please.": "18b8992f1c", "We have plastic and cardboard ones.": "ff60753f5b", "Is the plastic one strong?": "27a0c54e30", "Yes, it is strong.": "df6400bacb"});
    Object.assign(AUDIO_MAP, {"I want a monitor stand, please.": "84395333de", "This one is metal.": "4131d579c4", "Does it fit a big screen?": "b96d923fa2", "Yes, it fits screens up to twenty-seven inches.": "9197a520bc", "It is two hundred and fifty pounds.": "16dd942337"});
    Object.assign(AUDIO_MAP, {"I want a footrest for my desk, please.": "6e0f1c21f6", "This footrest is soft.": "bddb46806d", "Is the cover washable?": "54d3f997b3", "Yes, you can wash it.": "597d4b9837", "It is one hundred and twenty pounds.": "65ae058308"});
    Object.assign(AUDIO_MAP, {"I want a wrist rest for my keyboard, please.": "77e7812b66", "This one is memory foam.": "62a2d22c84", "Is it comfortable?": "ea18aacf46"});
    Object.assign(AUDIO_MAP, {"I want a USB hub, please.": "fbdef6a5fa", "This one has four ports.": "9bb4250ca9", "Does it work with any computer?": "37d1a122b1", "Yes, it works with any computer.": "35dc210ccb"});
    Object.assign(AUDIO_MAP, {"I want a desk bell, please.": "21ee47f222", "This one is silver.": "861407ec16", "Does it ring loudly?": "343ebbef5a", "Yes, it has a clear ring.": "ba51b131ad"});
    Object.assign(AUDIO_MAP, {"I want a book light, please.": "4cfa03690b", "This one clips on your book.": "2195729134", "Is the light bright?": "a35c09c073", "Yes, and it is soft on the eyes.": "3ec4d3451a"});
    Object.assign(AUDIO_MAP, {"I want a cable organizer, please.": "bcdb437710", "This box has ten clips.": "d161ddd6b9", "Do they stick on the desk?": "b8b10f25fd", "Yes, they stick well.": "ec063fe349"});
    Object.assign(AUDIO_MAP, {"I want a laptop stand, please.": "cb9cab1134", "This one is aluminum.": "eaf02366f1", "Does it fold flat?": "62ea7bc215", "Yes, it folds flat.": "3b5435476b", "It is one hundred and eighty pounds.": "de911c17fd"});
    Object.assign(AUDIO_MAP, {"I want a ring light, please.": "e6a4c1c958", "This one has three light modes.": "33e6609791", "Does it come with a stand?": "8070025ba9", "Yes, it comes with a stand.": "955b65fbc0", "It is two hundred and twenty pounds.": "eabbbc3b20"});
    Object.assign(AUDIO_MAP, {"I want a headphone stand, please.": "59923b6442", "This one is wood.": "a354a9033b", "Is it stable?": "6c7dff5c5c", "Yes, it will not fall.": "beb7de3089"});
    Object.assign(AUDIO_MAP, {"I want a document holder, please.": "7fd25ae884", "This one stands next to your screen.": "bc8f6adaed", "Can I change the angle?": "bbff5d7f01", "Yes, you can change the angle.": "f58e256307", "It is one hundred and ten pounds.": "fe3a5a455d"});
    Object.assign(AUDIO_MAP, {"I want a tablet stand, please.": "c9b7d50593", "This one is small and light.": "62b8c9f72c", "Does it fit my tablet?": "6f0ec69063", "Yes, it fits all tablets.": "66b2daa03f"});
    Object.assign(AUDIO_MAP, {"I want a monitor arm, please.": "ca1fe26baa", "This one holds one screen.": "88297f1e7d", "Can I move it up and down?": "b7bf267051", "Yes, up and down.": "a70c12176f", "It is three hundred and fifty pounds.": "c5fa02b350"});
    Object.assign(AUDIO_MAP, {"I want a desk shelf, please.": "85efe52ed8", "This one has two levels.": "23bae37c90", "Is it easy to assemble?": "9fc90ec362", "Yes, it takes five minutes.": "387d1d7020", "It is one hundred and thirty pounds.": "ed9cd7d399"});
    Object.assign(AUDIO_MAP, {"I want a desk charger, please.": "666e0d021e", "This one charges four devices at once.": "de159028a3", "Does it come with a cable?": "8f68712e65", "Yes, one cable is included.": "75e587c060", "How fast does it charge?": "216c2be28f", "It charges your phone in one hour.": "3ab358c321"});
    Object.assign(AUDIO_MAP, {"I want an office chair, please.": "2b5ff1db97", "This one has good support.": "033d7433af", "Can I try it?": "75b6fd6ab8", "Sure, sit down.": "c02b10f77b", "Is the height adjustable?": "02df2a90fb", "Yes, it goes up and down.": "4c8d42da88"});
    Object.assign(AUDIO_MAP, {"Is that everything?": "4d885ba9ac", "Do you deliver?": "15aa402f74", "Yes, we deliver anywhere in Cairo.": "aee4135146", "How much is delivery?": "b9aead85f7", "Will it come tomorrow?": "f17297aace", "Yes, tomorrow morning.": "8b867205aa", "Perfect. Please send it.": "b845a87f90"});
    Object.assign(AUDIO_MAP, {"I want a microphone, please.": "7da05804ad", "This one plugs into the computer.": "04e30be280", "Does it work with a laptop?": "498b2ef323", "Is the sound clear?": "adf0fdae9e", "Yes, it is very clear.": "e50d03ee8c", "Sounds good. I will take it.": "679bccab8b"});
    Object.assign(AUDIO_MAP, {"Delivery!": "b5d73a5d5b", "Who is it?": "5930063ae3", "I have a package for you.": "f3c812c5bc", "I will open the door.": "c8b98bd6a7", "Please sign here.": "0f830d7c2f", "Do I need to pay anything?": "83a2026f5b", "No, it is already paid.": "64d47d5d31"});
    Object.assign(AUDIO_MAP, {"This one is three thousand pounds.": "8b2b191e83", "Can I pay in instalments?": "e3735c3996", "Yes, over six months.": "88d3f38277", "How much is the first payment?": "ef80c9c19f", "Five hundred pounds.": "dea346ffc6", "Do I need a deposit?": "a587659de1", "No, just your ID.": "aea9fa387c", "Okay. Let me think about it.": "6efadfca8c"});
    Object.assign(AUDIO_MAP, {"I am here to pick up my order.": "34e30ab631", "What is your order number?": "4ca52d23a0", "Here is my order number.": "ecfcfa6594", "I will check it for you.": "0380b15133", "Do I need to show my ID?": "321009c034", "Here it is.": "7f5577b1c8"});
    Object.assign(AUDIO_MAP, {"I need a spare key, please.": "d8a9251981", "Do you have the original?": "a9215655f7", "Yes, here it is.": "41bd9e3947", "It will take ten minutes.": "7407db5e12", "How much does it cost?": "937807866f", "Twenty pounds.": "ad85225c0e", "Fine. I will wait.": "f6fedbfe0a"});
    Object.assign(AUDIO_MAP, {"I need ink for my printer.": "b5bb3cdbba", "Which printer do you have?": "9d4e27c60e", "It is written here.": "6f0c658074", "This is the right one.": "fc813efd06", "How many pages does it print?": "c178e5d4a3", "About two hundred pages.": "d0b84f6aea", "Good. I will take one.": "acb8a99b83"});
    Object.assign(AUDIO_MAP, {"Is the job still available?": "ae4dcfab24", "Yes, we need one person.": "a2707864ab", "Can I send my CV?": "f13b0e1e98", "Yes, send it by email.": "2f4eacdc48", "What is the salary?": "070ac3e76c", "We can discuss that later.": "7874e4245f", "Okay. I will send it today.": "ed37ef554f"});
    Object.assign(AUDIO_MAP, {"I need an HDMI cable.": "0745c8dff1", "How long do you need it?": "8341808e0d", "Two meters, please.": "5f6e7e3168", "This one is two meters.": "e38830be49", "Does it work with a TV?": "3a233b2970", "Yes, with any TV.": "ac1e3c06d1", "I will take this cable.": "e272da394d"});
    Object.assign(AUDIO_MAP, {"I want to print this file.": "2f64d27878", "Do you have it on a flash drive?": "80a4bf0ed8", "Yes, on this flash drive.": "e25d532662", "How many copies do you need?": "d92145d66a", "Ten copies, please.": "90a9e60272", "It will be ready in an hour.": "1885d99142", "Fine. I will come back later.": "22ea92f9bb"});
    Object.assign(AUDIO_MAP, {"Hello. I cannot find your building.": "b3dc26eaaf", "It is next to the pharmacy.": "78bbb7bd8e", "Is there a shop on the corner?": "51708e11c3", "Yes, a small supermarket.": "479b5cfde8", "I see it now.": "5ee1edb474", "I am standing at the door.": "250e4b218e", "I will be there in five minutes.": "8728bc6861", "Thanks. See you soon.": "68ddd336aa"});
    Object.assign(AUDIO_MAP, {"Hello. What is the problem?": "038ea55159", "The machine kept my card.": "7652e21920", "Which machine did you use?": "0cb81ac848", "The one outside, on the left.": "268331fdc1", "Can I see your ID, please?": "d374b299d7", "Here is my ID card.": "946403ccd0", "Your card was stuck. Here it is.": "0ff88da311", "Thank you. That is a big help.": "27d1c435f2"});
    Object.assign(AUDIO_MAP, {"Hello. What can I do for you?": "9589cef78e", "My internet data is finished.": "ef1f2ff472", "Which bundle do you want?": "9201d56352", "The ten gigabyte one, please.": "8bf50d241b", "It costs one hundred pounds.": "80d36fbff4", "Can I pay with my card?": "16da66747a", "Yes. Tap it here.": "dd1120fb40", "It works. Thank you.": "aa9fdd0e4e"});
    Object.assign(AUDIO_MAP, {"Yes? Do you need help?": "2c233e881e", "Excuse me. Where is the metro station?": "aea18f58d0", "Walk straight and take the second right.": "87cd9c7998", "How long does it take on foot?": "eaf8eb7108", "Ten minutes, more or less.": "96974b5ba8", "Is there an entrance on the other side?": "7a9d953571", "Yes, near the bakery.": "8b18305e51", "Great. I will go that way.": "cc8fe346a0"});
    Object.assign(AUDIO_MAP, {"Good evening. Is everything okay?": "02bee71961", "The light in the stairs is not working.": "d4c46cdddb", "Since when?": "3fbbdf97a5", "Since yesterday evening.": "f7ce2d3f8f", "I will tell the landlord.": "79ac8b81ff", "When will someone fix it?": "5bdd62b2ff", "Maybe tomorrow morning.": "4fa882819c", "Please let me know when he comes.": "c25152d6ec"});
    Object.assign(AUDIO_MAP, {"Gas company. Good afternoon.": "9850ce265f", "I need a gas cylinder, please.": "2b881228c8", "What is the address?": "17452046ad", "Building seven, third floor.": "c3e77751cb", "The man will come in an hour.": "f5f701ff4d", "Can he call me before he arrives?": "686b63c97f", "Yes. What is your number?": "14a1f91e4c", "I will send it in a message.": "dcd7bf2bf9"});
    Object.assign(AUDIO_MAP, {"Hello. Tell me what you need.": "a9132664cc", "I need a light bulb for the kitchen.": "834118e9c9", "Warm or cool light?": "755006a6cf", "Warm white, please.": "c08f1bdc74", "This one is twenty pounds.": "cb30726462", "Give me two of these.": "1e8ef43316", "Will that be all?": "2702a0ba09", "No, that is all. Thanks.": "3f7821a529"});
    Object.assign(AUDIO_MAP, {"Good morning. What can I do for you?": "a19b54fd0a", "I would like to order a cake.": "63d87cdc01", "For how many people?": "cd81191286", "For twelve people, please.": "c9ecbbf9d4", "When do you need it?": "857679de34", "Saturday morning, if possible.": "e56dc2edcb", "Do you want a message on it?": "a8c3cd0cbf", "Yes. Happy birthday, Omar.": "fa6671e540"});
    Object.assign(AUDIO_MAP, {"Morning. What would you like?": "d1a504eea1", "How much is a kilo of tomatoes?": "c45fa8db06", "Fifteen pounds a kilo.": "d0560f9c17", "Can you make it cheaper?": "d0c76fd22c", "It is very good quality.": "9075fb022e", "Okay. Give me two kilos.": "b711118f00", "Would you like some cucumbers?": "47c329486c", "No, that is enough. Thanks.": "66e07b52c8"});
    Object.assign(AUDIO_MAP, {"Hello. You are asking about the bike?": "1974be24b2", "Yes. Is it still available?": "106eeeae7f", "Yes, it is still here.": "4aee714c98", "Can I come and see it today?": "b56bec7b42", "Sure. Come after seven.": "99444836b0", "Where exactly should I come?": "5a6d92e61d", "The bike needs a new tyre.": "5bbf8f0cae", "Can you lower the price a little?": "795d79aac3"});
    Object.assign(AUDIO_MAP, {"Hello. Is everything okay?": "c45a015b2f", "Can I borrow your drill for an hour?": "cbc9ee1021", "Of course. Do you need it now?": "d0d8dd7510", "Yes, if you are not using it.": "54a8e98632", "I will bring it down.": "8208f71359", "Thanks a lot. I will return it tonight.": "dbf22334e6", "Do you need the box of bits too?": "2ac1106ea6", "Yes, that would help.": "54dc0f8fd6"});
    Object.assign(AUDIO_MAP, {"Hello. What can I get you?": "209dc0629b", "I need a SIM card for one week.": "38ef9d71e3", "May I see your passport?": "6c3c083c68", "Yes, I have it with me.": "8dc276b0c5", "This one has ten gigabytes.": "51c3d46126", "How much is this one?": "bdfd85a1ab", "Three hundred pounds.": "365833b7aa", "Okay. I will take this one.": "9f32418999"});
    Object.assign(AUDIO_MAP, {"Yes? What would you like?": "6e387bd4af", "One cold water, please.": "e9929b2e7f", "Big bottle or small?": "79f78d7daa", "Big, please. It is hot today.": "e4d1464123", "Do you want a bag?": "bfd1bcec26", "No, I will drink it here.": "10b3031159", "That will be ten pounds.": "6260095d4a", "Okay. Here is the money.": "89254f2497"});
    Object.assign(AUDIO_MAP, {"Water company. Good morning.": "ffec31cc71", "We have no water since morning.": "6c31e0283a", "Did you pay the bill?": "706165c907", "Yes, I paid it last week.": "d6af0db6fe", "We will send someone today.": "6863cf5538", "What is your building number?": "ba5e403590", "It is building twelve.": "71bd4100ce", "Please send the technician before noon.": "ff59c5f52c"});
    Object.assign(AUDIO_MAP, {"Good morning. What do you need?": "397c620966", "I would like to renew my ID card.": "9f30c761a0", "Do you have the old card with you?": "147461d21a", "Yes, and a copy of it.": "ca5a3955d7", "Fill in this form, please.": "476f82132e", "Where should I sign?": "1c82db34a7", "At the bottom of the page.": "5fd361fc57", "How many days will it take?": "e9622480d3"});
    Object.assign(AUDIO_MAP, {"Clinic. Good morning.": "4de85e0e87", "I would like an appointment with the doctor.": "ee27d86d0d", "Is it urgent, or can it wait?": "3c04a1d391", "No, but I would like one this week.": "8e20447152", "We have a slot on Tuesday at five.": "1e156c910a", "That is fine for me.": "6efd2c89b7", "May I have your name and number?": "442a66b4e1", "Sure. I will write them down.": "626e6a5cd6"});
    Object.assign(AUDIO_MAP, {"Good evening. Tell me what happened.": "35a35d8372", "I want to report a stolen phone.": "553f525fcc", "Where did it happen?": "ff941f22f0", "On the bus, about an hour ago.": "9ea8598dd9", "Do you have the phone's number?": "cabc567ab5", "Yes. It is written on this paper.": "7046dfa8ff", "We will call you when we find it.": "e708223f77", "Thank you. Here is my number.": "49fa37d2b6"});
    Object.assign(AUDIO_MAP, {"Hello. Are you calling about the flat?": "7ebd00beb4", "Yes. Is the flat still for rent?": "7af0bb7bcf", "It is. It is on the third floor.": "10d8776edc", "How much is the rent?": "07d0fadd50", "Four thousand pounds a month.": "401f8a0cf5", "Is it furnished?": "537e474596", "Yes, fully furnished.": "6e6f1669ce", "Can I see it tomorrow?": "1ef8dc3d42"});
    Object.assign(AUDIO_MAP, {"Good morning. Can I help you find an office?": "5e21c97323", "I am looking for the student affairs office.": "cf9a74d272", "The student affairs office is on the second floor.": "4a7a7991ee", "I want to renew my student card.": "9654b219f7", "Please complete this form.": "3affc95c1c", "Where do I write my name?": "af90ff1f5c", "At the top of the page.": "88a86ef458", "Do I need to bring a photo?": "0977e26ed6"});
    Object.assign(AUDIO_MAP, {"Good afternoon. Who are you visiting?": "a4524cf7ef", "I am visiting my uncle in room twelve.": "c60e59b0b0", "Visiting hours begin at four.": "20cc535a4c", "Can I wait in the hall?": "0c4a126cf5", "The chairs are near the lift.": "0241cde490", "Where is the lift, please?": "3cad3f297e", "At the end of the corridor.": "03372859c0", "Thanks for your help.": "38ddc7135b"});
    Object.assign(AUDIO_MAP, {"Good afternoon. What is the problem?": "ea85022aaa", "My phone will not charge.": "0812fa7b70", "Is the cable working?": "b50cefe8ff", "I tried a new cable this morning.": "0121fdbe18", "The charging port is dirty.": "b7ede1b33c", "Can you clean the charging port?": "629cb8eb18", "Ten minutes, no more.": "542461f7a0", "I will wait in the shop.": "f6ff3d80b6"});
    Object.assign(AUDIO_MAP, {"Good evening. What would you like?": "a9761de8a6", "Two tickets for Friday's match, please.": "d6c3778d94", "Where would you like to sit?": "dc1b1d1289", "Behind the goal is fine for us.": "4c1e4bd30c", "Those seats cost three hundred pounds.": "505f6191ab", "That is fine. Two tickets, please.": "0fb5b0cc0d", "Do you want a receipt?": "8c959efe95", "Yes, please. A receipt helps.": "180dc0afe1"});
    Object.assign(AUDIO_MAP, {"Good afternoon. What happened to the glasses?": "1d3be7f866", "The frame is broken at the corner.": "caef949f8d", "We can fit a new frame today.": "b05fa2beef", "How much does a new frame cost?": "522fd2ea30", "A new frame costs four hundred pounds.": "1c9a34fdf8", "That is more than I expected.": "11a96cd757", "Do you want the same shape as before?": "33c8fb7ba5", "Yes, please. The same shape is fine.": "db31bfea89"});
    Object.assign(AUDIO_MAP, {"Good morning. What can I copy for you?": "f4e4550f6d", "I need a spare key for my flat.": "a3efb5093c", "Which key do you want to copy?": "8b60b08209", "The front door key, please.": "68e17beffe", "This key takes ten minutes.": "55cff78964", "Can you make two copies?": "e37a01a477", "Two copies cost sixty pounds.": "f6145dd6e6", "That is fine. Please make two.": "9556e04bde"});
    Object.assign(AUDIO_MAP, {"Good afternoon. Are you joining the library?": "6049202b02", "Yes, please. I would like a library card.": "b03b919f78", "You need your identity card and one photo.": "d1a683bc5e", "How many books can I borrow?": "c9fbd18e36", "You can borrow three books for two weeks.": "8040ff61d8", "Can I borrow books in English?": "198ab085c4", "Yes. The English books are on the first floor.": "3afd63d74c", "That is good. I will start today.": "6b76388654"});
    Object.assign(AUDIO_MAP, {"Good evening. Are you interested in joining?": "a38280ced7", "Yes. How much is one month?": "f52f886233", "One month costs eight hundred pounds.": "eeda2ed1e4", "Can I try one free session first?": "2348cb8c56", "Yes. The first session is free.": "cc1fc904f0", "What time does the gym open?": "379de8ff3d", "We open at six.": "cfbbe88ce5", "Good. I will come tomorrow morning.": "36d1c26460"});
    Object.assign(AUDIO_MAP, {"Good morning. What is the problem with the car?": "348d9dea44", "There is a strange noise from the engine.": "cc9932d948", "We can check the car this afternoon.": "029a7eebc7", "How long will the check take?": "5449418941", "The check takes about one hour.": "9ab2d6b19f", "Can you call me when the car is ready?": "5450a418fd", "Yes. We have your phone number.": "ca74513d32", "Thank you. I will be outside.": "bd27cb11fa"});
    Object.assign(AUDIO_MAP, {"Good evening. Do you have a reservation?": "f96e3d8965", "Yes. The reservation has my name.": "e3a745eacd", "Your room is on the third floor.": "4e29e4f713", "Is breakfast included in the price?": "7591a7a051", "Yes. Breakfast is from seven to ten.": "d086b8f29e", "What is the password for the wifi?": "043e55ed86", "The password is on your key card.": "fdcc8175e2", "Thank you. That is very helpful.": "e4ddfe8263"});
    Object.assign(AUDIO_MAP, {"Good morning. May I see your passport?": "cc11349e9f", "Here is my passport and my ticket.": "308768fc3d", "Do you have any bags to check in?": "629549541a", "Yes. One bag, please.": "b49c5438c9", "Please put the bag on the belt.": "07610f9031", "Can I have a window seat?": "a1e6b3e995", "Yes. Your seat is next to the window.": "4a4f969ea5", "Thank you. What time is boarding?": "b12dddb0db"});
    Object.assign(AUDIO_MAP, {"Good evening. Where are you going?": "5604515fe0", "To the train station, please.": "f8b712ef8a", "The station is about twenty minutes from here.": "ea4e427edf", "How much is the fare?": "791dc2f286", "The fare is about eighty pounds.": "3f6d799a29", "Can you stop at the pharmacy on the way?": "5a3ece9156", "Yes. There is one on the next street.": "402df40e1b", "Thank you. Please stop there for five minutes.": "d88d34b48f"});
    Object.assign(AUDIO_MAP, {"Hello. Is everything fine in the flat?": "803b598884", "The tap in the kitchen is leaking.": "66e697a90c", "I can send a plumber tomorrow morning.": "7cd83e0363", "What time will the plumber arrive?": "70efa7c6b3", "The plumber arrives at nine in the morning.": "4012a7d2d3", "Do I need to be at home?": "63f29481cb", "Yes. The plumber needs someone at home.": "914542a971", "Fine. I will stay at home until noon.": "9cb8567d23"});
    Object.assign(AUDIO_MAP, {"Hello. Is something wrong?": "8aea1d95fe", "The television is very loud at night.": "7f30fc288d", "I did not know. Sorry about that.": "cd7c552c81", "Could you turn the sound down after eleven?": "087cd12081", "Yes. I will turn the sound down.": "a492641cf0", "Thank you. The walls are thin in this building.": "5308dd8b6a", "I will tell my family tonight.": "0f7e42bf19", "That is very kind. Good night.": "6ade88f48a"});
    Object.assign(AUDIO_MAP, {"Good morning. What can I get you?": "203e46ed41", "One kilo of chicken, please.": "8d238b1127", "Do you want the chicken cut into pieces?": "69c3214aa6", "Yes, please. Cut into small pieces.": "9f91d4d3d9", "Anything else today?": "05448c267c", "Two hundred grams of mince, please.": "d4cf7357f1", "That is two hundred and fifty pounds.": "932d152ba3", "Here you are. Have a good day.": "8d35baf40b"});
    Object.assign(AUDIO_MAP, {"Good morning. Are you buying a card?": "b764d79cab", "I want to buy a bus card, please.": "26b8d6fe96", "A new card costs twenty pounds.": "2cfcab8d92", "How many trips does the card cover?": "9e1c5d53a4", "The card covers ten trips.": "571346b63d", "Can I add more trips later?": "35e7b0eeba", "Yes. You can add trips at any machine.": "773ccf135b", "Great. I will take one card.": "4c907688af"});
    Object.assign(AUDIO_MAP, {"Good afternoon. Are you collecting a parcel?": "d57cb13f97", "I am here to collect a parcel.": "27b809c379", "Do you have the message with the number?": "7750e219a4", "Yes. The number is on my phone.": "30c0e67bbd", "Please write your name and the date here.": "789c8cd8f8", "Should I write the date too?": "c0c0731994", "Yes. The date goes under your name.": "ca6377880c", "Thank you. Is there anything to pay?": "9f59514526"});
    Object.assign(AUDIO_MAP, {"Good morning. What are you applying for?": "cd187b7131", "I want to apply for a visit visa.": "68c33b1185", "Do you have all the papers?": "2231374b1b", "I have the form and my passport.": "7139a9af5b", "You also need a photo and a bank statement.": "8473161cfd", "How long does the visa take?": "340af1da84", "The visa takes about ten days.": "d385033f2c", "Thank you. Can I pay the fee today?": "67b34b1554"});
    Object.assign(AUDIO_MAP, {"Good afternoon. Are you interested in a course?": "df8cbb9aa4", "Yes. I want to improve my English.": "eae6d93b4e", "We have classes in the morning and the evening.": "be49f72e47", "How many students are in a class?": "d007d38e6b", "There are eight students in a class.": "1850665fc1", "How much is the course?": "b45e7c7490", "The course costs one thousand pounds.": "4ff3f3bf6d", "Can I join the evening class?": "67e54345a8"});
    Object.assign(AUDIO_MAP, {"Good afternoon. What are you looking for?": "dfed88bd6b", "I left my bag on the bus this morning.": "ec98965f0d", "Which bus did you take?": "8266b82b41", "The number ten bus from the station.": "8596d6feab", "What colour is the bag?": "5ee8468d3c", "The bag is small and black.": "73f1d30874", "We have one bag here. Is this yours?": "72c2abdfb9", "Yes. That is my bag. Thank you.": "6cea39a974"});
    Object.assign(AUDIO_MAP, {"Good morning. Are you returning a ticket?": "7d5b712ede", "I want to return this train ticket.": "8421fff059", "Was the ticket bought online?": "3b7ad43bb6", "Yes. I bought it on the website.": "1b91bb8dc2", "You can get a refund minus a small fee.": "5da803dbca", "How much is the fee?": "9930780f50", "The fee is fifty pounds.": "a37e057302", "Fine. Please go ahead with the refund.": "4107857eb2"});
    Object.assign(AUDIO_MAP, {"Good morning. Are you sending a parcel?": "aa8e7a2743", "Yes. I want to send this box to Alexandria.": "4a2a7467fd", "Please put the box on the scale.": "1358f0eb87", "Is the box too heavy?": "a8a2ce1fef", "The box is three kilos.": "b74146c2b3", "How long does delivery take?": "0d85091f57", "Delivery takes two days.": "86312e2171", "Fine. I will send the box today.": "a52e9e1485"});
    Object.assign(AUDIO_MAP, {"Good evening. Is everything all right?": "b4252bb420", "The air conditioning is not working.": "232be9051b", "I am sorry. I will send someone up.": "f61259c862", "How long will that take?": "0fc37e96c5", "About fifteen minutes.": "f7e09e233e", "Can I change rooms if it cannot be fixed?": "969e3583bf", "Yes. We have another room on the same floor.": "cd7d0f6bb8", "Thank you. That would help a lot.": "3b3ae79255"});
    Object.assign(AUDIO_MAP, {"Good morning. Are you topping up the meter?": "5e1e5ae9ea", "Yes. I need credit for the electricity meter.": "5f04b8b8c7", "How much credit do you need?": "2164ed15d2", "Two hundred pounds, please.": "c62f821296", "Put the card in the machine here.": "2fa09b83b9", "How do I use the card?": "08266a0a59", "The number is printed on the receipt.": "f5f317593c", "Thank you. I will keep the receipt.": "063d7dd64a"});
    Object.assign(AUDIO_MAP, {"Good morning. What can I get you today?": "5d5c58baf6", "I need one kilo of fish, please.": "603bfd51e6", "The fish is eighty pounds a kilo.": "258f9d0af8", "That is fine. Please weigh one kilo.": "4fbb1b2a67", "Would you like the fish cleaned?": "8fc9b20f06", "Yes. Please clean the fish for me.": "ded2170d09", "Anything else for you today?": "d9baf2eeec", "No, thank you. That is all.": "3fa0246ba0"});
    Object.assign(AUDIO_MAP, {"Good morning. How can I help your cat today?": "fbfc7c3ec1", "My cat is not eating well.": "c4a973b1d0", "We can see the cat this afternoon.": "e6cef1da61", "What time is the appointment?": "0157e63613", "The appointment is at four in the afternoon.": "bd5c700bf6", "That works for me. Thank you.": "dffb115403", "The visit costs two hundred pounds.": "9d6e8269e6", "Is the payment at the desk?": "41ec3dcbc9"});
    Object.assign(AUDIO_MAP, {"Good morning. Are you looking for a school uniform?": "8304928abd", "Yes. I need a uniform for my son.": "e8ef4c4dbd", "What size does your son wear?": "1f72fa99fd", "The medium size, please.": "a01c06c202", "We have the uniform in blue and grey.": "f2297fe18a", "Blue is good. I will take the blue uniform.": "823838b7de", "The uniform costs three hundred pounds.": "4f5e6bfd5f", "Can I exchange the uniform if the size is wrong?": "7c103c709e"});
    Object.assign(AUDIO_MAP, {"Good morning. How many water bottles do you need?": "8bd481b950", "I need two bottles of water, please.": "b1af70aee1", "Where should we deliver the bottles?": "ca5351c28e", "Please deliver the bottles to my flat.": "f0a6d5b58f", "We can deliver this evening.": "b597ada6fc", "What time will the delivery arrive?": "7e3bb10d9d", "The delivery costs sixty pounds.": "4524c939b6", "That is fine. Please bring the water this evening.": "9658b5b0aa"});
    Object.assign(AUDIO_MAP, {"Good morning. Are you here for the car inspection?": "8b4dda6efd", "Yes. I am here for the yearly car inspection.": "ab0a785e77", "Please give me the car papers.": "6bae274615", "Here are the papers for the car.": "ec3ed36673", "The inspection takes about twenty minutes.": "a898165a21", "Where should I wait for the car?": "4cb152fad9", "The inspection costs one hundred pounds.": "9d12dd1705", "Can I pay by card at the window?": "7087fd0625"});
    Object.assign(AUDIO_MAP, {"Good morning. What can I clean for you today?": "01e2777f61", "I need the carpet in my flat cleaned.": "2f17c6557f", "How many rooms have carpets?": "086e1b622b", "The carpet is only in the living room.": "5caef160f7", "We can come on Saturday morning.": "c4ff705159", "Saturday morning is good for me.": "cb3fb07bfc", "The cleaning costs two hundred pounds.": "01cb170731", "Please bring the cleaning machine with you.": "52f0849102"});
    Object.assign(AUDIO_MAP, {"Good morning. Technical support. How can I help?": "eb33f18fb9", "The internet is not working since yesterday.": "4c7e7de944", "Is the router switched on?": "8dbcd63972", "Yes. The lights on the router are on.": "1aabb22f02", "We can send a technician tomorrow.": "c3f27349eb", "What time will the technician arrive?": "fea9615aee", "The visit is free of charge.": "3d30cce6d3", "Thank you. I will wait at home in the morning.": "2d8ac9dbda"});
    Object.assign(AUDIO_MAP, {"Good morning. School transport office. How can I help?": "f8c9dc0970", "I want to ask about the bus to the school.": "5e88f6a10d", "Which area do you live in?": "2ccaef0624", "I live near the main square.": "d81082db09", "The bus picks up the children at seven.": "1d8cceafdc", "What time does the bus come back?": "0664e603ac", "The monthly fee is three hundred pounds.": "ead167dd10", "Please send me the bus route by message.": "8be684a685"});
    Object.assign(AUDIO_MAP, {"Good morning. Are you here to rent a locker?": "3435bd6851", "Yes. I want to rent a locker for a month.": "681975eec3", "The small locker is twenty pounds a month.": "c734bb2824", "I will take the small locker.": "3f518ee5c8", "Please bring a padlock for the locker.": "9d698cacfc", "Is the key deposit returned at the end?": "123ddf4c6d", "Yes. The deposit is returned when the key comes back.": "b07a3c34ef", "Good. Please write the locker number for me.": "0109325cb6"});
    Object.assign(AUDIO_MAP, {"Good morning. How can I help you at the bank today?": "00e1128b0c", "I need a statement for the last three months.": "a5cb9842f7", "Do you need the statement for a visa?": "d1d0e20b5b", "Yes. The embassy asked for a bank statement.": "053e1bd80b", "The statement is printed in five minutes.": "c49d6f1f8d", "Is there a stamp on the statement?": "e01efce804", "Yes. The manager signs and stamps the statement.": "da5cef106f", "Thank you. Please print two copies.": "9647e5c1c1"});
    Object.assign(AUDIO_MAP, {"Good morning. What can I do for you at the post office?": "0176a9c0a8", "I need five stamps for these letters.": "970df04ab7", "Do you want local or international stamps?": "63aa62623f", "Two international stamps and three local stamps.": "8658de1398", "The stamps cost forty pounds.": "779782663d", "Where can I post the letters?": "23c35abe7a", "The post box is outside the door.": "a3ed9fe784", "Thank you. I will post the letters now.": "9485d59cc0"});
    Object.assign(AUDIO_MAP, {"Good morning. What can I help you with today?": "dc8fa21d3b", "Can you unlock this phone for me?": "5f0775c519", "Where was the phone bought?": "c2cd3e7ed0", "The phone was bought in another country.": "c71cc15d34", "It takes two days to unlock the phone.": "6a1ae00e73", "How much does the unlock cost?": "3c97f466bb", "The unlock costs one hundred pounds.": "40f460d95d", "Please call me when the phone is ready.": "7d18624721"});
    Object.assign(AUDIO_MAP, {"Good morning. How can I help you at the gym?": "4acb2e0990", "I want to cancel my membership.": "6a15f9127b", "May I ask why you want to cancel?": "c02c5da0d1", "I am moving to another city.": "c6ce2c6b3f", "The membership ends next month.": "b28b49176e", "Will I pay for next month?": "ae2034afb2", "No. The payment stops this month.": "7b36f15019", "Please send the cancellation in writing.": "ed94daedf3"});
    Object.assign(AUDIO_MAP, {"Good morning. City library. How can I help you?": "f146624aab", "I want to renew the book I borrowed.": "bfc2b279d3", "When is the book due back?": "c7cc4ce3bf", "The book is due back on Sunday.": "e11e21fdcb", "The book is renewed for two more weeks.": "8a2e380a53", "Can I renew the book by phone next time?": "6b0f5219d9", "Yes. Call us before the due date.": "d7aa986e25", "Thank you. I will call before the due date.": "4ea4114911"});
    Object.assign(AUDIO_MAP, {"Good morning. School office. How can I help you?": "9c77abac3b", "I want to pay the school fees for this term.": "573923ef75", "Which class is your son in?": "e85c50769d", "My son is in the third grade.": "2957b090e8", "The fees are three thousand pounds.": "a11a8d1953", "Can I pay the fees in two parts?": "582bcb356d", "Yes. The first part is due this week.": "21267d2a0c", "Please give me a receipt for the payment.": "54672660b2"});
    Object.assign(AUDIO_MAP, {"Good afternoon. Thank you for coming to the meeting.": "db886fd522", "Thank you for having me. How is my son doing at school?": "55258e9906", "Your son is doing well in his lessons.": "bc7bdf8491", "Does my son finish his homework every day?": "fc3504ad7f", "Yes. Your son finishes the homework before dinner.": "953c77e0df", "Should my son practice his reading more at home?": "83070ef16c", "Yes. Please ask your son to read for twenty minutes every night.": "21051413d9", "Thank you for your time. I will visit the school again next month.": "f6b57e9ace"});
    Object.assign(AUDIO_MAP, {"Good morning. Can I help you with something?": "783b5b0c66", "Yes. I want to sign the permission form for the school trip.": "284de36564", "The trip is next Thursday. Please read the form first.": "d3e71785c6", "Where will the students go on the trip?": "afcbe46f91", "The students will visit the science museum.": "2e1d1bc4a0", "What time will the bus return to the school?": "c1e7750019", "The bus will return at two o'clock in the afternoon.": "6b0f2686ab", "Thank you. I will bring the signed form tomorrow.": "ba7412d188"});
    Object.assign(AUDIO_MAP, {"Good evening. Are you looking for something?": "93520119c8", "Yes. I need the English textbook for the fourth grade.": "2323c99b76", "Which edition does the school use?": "bc2e6ac140", "The school uses the new edition from this year.": "5a12ca6971", "We have it. The price is two hundred pounds.": "edb2449ff3", "Do you have a notebook for the class as well?": "a49e0ece07", "Yes. The notebooks are on the second shelf.": "2afdd1d2da", "Thank you. I will take the textbook and one notebook.": "5dd0473cb2"});
    Object.assign(AUDIO_MAP, {"Welcome to the sports club. Which activity do you want?": "d5cabf83f0", "I want to register my son for the football team.": "5324990a00", "How old is your son?": "faa7702c74", "My son is ten years old.": "262771e968", "The training is on Sunday and Tuesday at five o'clock.": "11ecd49947", "Does my son need special shoes for the training?": "418020b378", "Yes. Your son needs sports shoes and a water bottle.": "cb2a6ae58e", "Thank you. My son will start the training this Sunday.": "c8f9983b27"});
    Object.assign(AUDIO_MAP, {"Hello. What would you like from the school canteen?": "d5d94c3c10", "I would like a cheese sandwich and an orange juice.": "f8937d4f64", "Would you like tomato in the sandwich?": "7871851f84", "Yes. Please add tomato but no onion.": "395c0de899", "The total is eight pounds.": "dcc5d3c886", "Here are ten pounds. Please give me the change.": "7b03a7897d", "Here is your change, two pounds. Enjoy your break.": "2dd0515506", "Thank you very much. See you tomorrow.": "42bf59abab"});
    Object.assign(AUDIO_MAP, {"School reception. How can I help you?": "9e8c834be6", "My son lost his water bottle at school yesterday.": "2fd1b15b15", "What color is the water bottle?": "be30302a64", "The water bottle is blue with a white cap.": "ffa7de8779", "Please wait here. I will check the lost items box.": "3b4ab86671", "Thank you. I will wait near the front door.": "2ad08f8497", "We found a blue water bottle. Is this the one?": "772db7f222", "Yes. That is my son's water bottle. Thank you very much.": "b4925afdb1"});
    Object.assign(AUDIO_MAP, {"Good morning. Do you have a note for the teacher?": "13bdce12f6", "Yes. My son was sick yesterday and stayed at home.": "a8ed96df15", "Is your son feeling better today?": "ebbad686d2", "Yes. My son is feeling much better today.": "845c4e59e8", "Please write the date on the note.": "8f8ac91425", "I wrote the date and my phone number here.": "f2a838b50b", "Thank you. The teacher will see the note today.": "136fd19544", "Please tell the teacher that my son will bring his homework tomorrow.": "11de229693"});
    Object.assign(AUDIO_MAP, {"Hello. What do you need to copy?": "9e03292fa0", "Please make ten copies of this form.": "3ffc230774", "Do you want black and white or color copies?": "eb776708c5", "Black and white copies are fine.": "7ac989bd50", "Do you want the pages stapled together?": "4b8883b624", "Yes. Please staple each form separately.": "4e0c8b72d6", "Ten copies are five pounds.": "0c6e2e93ea", "Here is the money. Thank you for your help.": "a24372a28f"});
    Object.assign(AUDIO_MAP, {"Hello. Which subject does your son need help with?": "208244751e", "My son needs help with math this term.": "632cc3502f", "How many lessons does your son want each week?": "049fd306a8", "Two lessons each week are enough.": "dc81708f9d", "Each lesson is one hour. The first lesson is on Saturday.": "90b92fec93", "Saturday at four o'clock is a good time.": "77e3bc608d", "Please bring the math book to the first lesson.": "8b374a3ed9", "Thank you. My son will bring the book and a notebook.": "02f9334a6b"});
    Object.assign(AUDIO_MAP, {"Hello. Are you here for the class photo?": "73585286f1", "Yes. I want to order the class photo for my son.": "78a49314bc", "Do you want the small photo or the large photo?": "b396a572a3", "I would like the large photo with a frame.": "991ec00049", "The large photo with a frame is forty pounds.": "17ba0a66ee", "That is fine. Can I pay next week?": "e0f7151075", "Yes. Please pay before the end of the month.": "88e60823f2", "Thank you. I will pay on Sunday morning.": "f21c1e7d1d"});
    Object.assign(AUDIO_MAP, {"Welcome to the chess club. Are you a new member?": "491a997b5a", "Yes. My son wants to join the chess club.": "5fac4d99ee", "Has your son played chess before?": "703f920c94", "My son played with his grandfather last year.": "e89f647e32", "Good. The club meets every Wednesday after school.": "8ec77939a3", "How long does each meeting last?": "ae8b40b8b7", "Each meeting lasts one hour.": "de24f8dd6a", "Thank you. My son will come this Wednesday.": "d8c3c3fd33"});
    Object.assign(AUDIO_MAP, {"Hello. Are you here about the science fair?": "439acdd6fb", "Yes. My son has a project for the science fair.": "181eee84c7", "What is the project about?": "c0ff02bbd5", "The project is about plants and water.": "d07a2f582a", "Please bring the project to the school hall on Thursday morning.": "e9c1ffb862", "What time should we arrive at the school hall?": "a903c2f220", "Please arrive at eight o'clock. The fair starts at nine.": "01d5cd5bd4", "Thank you. We will arrive on time.": "06538e2d16"});
    Object.assign(AUDIO_MAP, {"Hello. This is the school secretary.": "12a8e14788", "Hello. I want to ask about the exam schedule.": "938f82797e", "The exams start on the tenth of January.": "2ef64dba09", "Which subject is the first exam?": "4a805bcd12", "The first exam is English at nine in the morning.": "9d18b241d4", "How long is the English exam?": "7a07363a82", "The exam is two hours long.": "887378da27", "Thank you. Please send the full schedule to my phone.": "e453f51ced"});
    Object.assign(AUDIO_MAP, {"Good afternoon. What can I do for you?": "fcf57ae61a", "I would like to get my son's report card.": "eadb2c71b3", "Which grade is your son in this year?": "e97acc6400", "My son is in the fifth grade this year.": "c4b67b2454", "The report card is ready. Please sign this paper first.": "fd25bebb41", "Where should I write my name?": "3d09f17cb5", "Write your name at the bottom of the paper.": "9ed7c06d21", "Thank you. My son did well in English this term.": "98a91d9a9a"});
    Object.assign(AUDIO_MAP, {"Good morning. This is technical help for parents.": "b6cdcefd36", "I cannot open the school application on my phone.": "27b4e16879", "Do you see an error message on the screen?": "aecd4071fc", "Yes. The screen says the password is wrong.": "c64b6f4685", "Please press the button to reset the password.": "027e184c46", "I pressed the button. What should I do now?": "1a4c86d884", "Check your email. We sent a new link.": "dd9c9fe8e1", "I got the link. Thank you for your help.": "3d0cd5125e"});
    Object.assign(AUDIO_MAP, {"Good afternoon. This is the school office.": "a9a3fc4292", "I lost my phone at school today.": "a89573c5a5", "What color is your phone?": "a3d28f5e8c", "My phone is black with a blue case.": "88a253e63b", "Where did you see the phone last?": "045fbb66a8", "I saw the phone in the science room.": "6a9b40befe", "We found a black phone. Please show your student card.": "d95f3b892b", "Here is my student card. Thank you very much.": "ddcff38573"});
    Object.assign(AUDIO_MAP, {"Hello. Do you need something from the office?": "9f05e43f7d", "I need a locker for my books.": "429163e274", "Which grade are you in?": "0c16f3c1de", "I am in the second grade.": "ea0a6e3000", "Locker number twelve is free. Here is the key.": "883c2060f9", "Thank you. When should I return the key?": "4525d77535", "Please return the key at the end of the year.": "79e47d4202", "I will return the key on the last day.": "e6ca92b270"});
    Object.assign(AUDIO_MAP, {"Welcome. Are you here for your new books?": "6150a24286", "Yes. I need the books for the second grade.": "97ae6c0403", "Please write your name on this list.": "bebc964913", "I wrote my name on the list.": "bdbac9b6ad", "Here are five books. Please check the covers.": "9fa329491b", "One book has a torn cover. Can I get another?": "aa79eddfdd", "Yes. Take this book instead.": "8142006855", "Thank you. Now all the books are fine.": "0d592e4a79"});
    Object.assign(AUDIO_MAP, {"Good evening. Can I help you with something?": "2533030f82", "The zipper on my school bag is broken.": "9207328643", "Please show me the bag.": "a26ad4c0ca", "Here is the bag. The zipper is stuck.": "8478c6ed0e", "I can fix the zipper. Please come back in one hour.": "adfc797af5", "Okay. I will come back in one hour.": "9bb3476b5b", "Here is your bag. The zipper works now.": "341106c6c3", "Thank you very much. The bag looks good.": "b06131c1b4"});
    Object.assign(AUDIO_MAP, {"Hi. Why are you looking in your bag?": "332056b66b", "I cannot find my pen.": "587f8796e3", "Do you want to borrow my pen?": "72afc6a6dd", "Yes. Can I use your pen for the test?": "228852ba4e", "Sure. Please give the pen back after the test.": "dfd347ba79", "I will give the pen back after the test.": "66aaf3febf", "Good luck on the test.": "72edf84321", "Thank you. I will do my best.": "0617707d33"});
    Object.assign(AUDIO_MAP, {"Where is the water fountain, please?": "36014c3813", "The water fountain is next to the gym.": "9aa0b5ad7e", "Is the gym on this floor?": "c2d69a7876", "No. The gym is on the ground floor.": "38ced79744", "I will take the stairs down.": "3582588a34", "Good. The stairs are on the left.": "e96f07d5c3", "Thank you. I see the stairs now.": "cbe9223cd6"});
    Object.assign(AUDIO_MAP, {"What are you reading on the board?": "a876e97790", "I am reading a notice about the holiday.": "2686696450", "Is school closed on Thursday?": "53ad7d7387", "Yes. School is closed on Thursday.": "69c2cd1439", "When do classes start again?": "dceafee769", "Classes start again on Sunday.": "8925a00db1", "Great. Thank you for telling me.": "c0c310c32e", "You are welcome. See you on Sunday.": "57447b31bd"});
    Object.assign(AUDIO_MAP, {"Good morning. Do you have a question?": "01880ca1ca", "Yes. The classroom is very cold today.": "55881a08fc", "Which window is open?": "100ee45112", "The window near my desk is open.": "031c39f785", "Please close the window and sit down.": "a4180c8dc2", "I closed the window. Thank you, teacher.": "62587ae9e9", "Is the room warm now?": "b733281214", "Yes. The room is warm now.": "008d1c5dec"});
    Object.assign(AUDIO_MAP, {"Hello. You look lost. Can I help?": "28b7da973c", "I cannot find room twelve.": "9cea5a8934", "Room twelve is on the second floor.": "f2bf9d10c7", "Is the room near the library?": "bd5410aad5", "Yes. Go past the library and turn right.": "37c800d431", "I will go past the library and turn right.": "103aeac532", "Good. You will see the door on the left.": "3ca3ee7821", "Thank you. I see the door now.": "f86458ddd5"});
    Object.assign(AUDIO_MAP, {"Good morning. What is the problem?": "313505c8bc", "I cannot see the board from my seat.": "cb15b5dcef", "Where do you sit now?": "b48f728271", "I sit in the last row.": "89fd7d8ffd", "Please move to the front row today.": "9ea4fc0fab", "Okay. I will move to the front row.": "ac18727cc7", "Can you see the board now?": "b9025848ee", "Yes. I can see the board clearly.": "d258f10ce6"});
    Object.assign(AUDIO_MAP, {"School is over. Are you going home?": "99ded9921c", "Yes. I live near the park.": "8306650781", "I live near the park too.": "855ca2833b", "Let us walk home together.": "4756d4058e", "Good idea. Do you want to cross at the light?": "c92ea3ac34", "Yes. We should cross at the light.": "bedcb131e6", "Wait for the green light.": "0ee0985c10", "Okay. Now the light is green.": "973c39e853"});
    Object.assign(AUDIO_MAP, {"Open your books to page ten.": "b0b4897b35", "Excuse me. Please speak slowly.": "d0051b7ae1", "Sorry. Is this speed better?": "92dfc58032", "Yes. Please repeat the page number.": "7497a0de60", "The page number is ten.": "9cae6becc4", "Thank you. I found page ten.": "44ec9f6427", "Good. Please read the first paragraph.": "786cb5c2d0", "I will read the first paragraph now.": "7633f29454"});
    Object.assign(AUDIO_MAP, {"Hi. We need one more player.": "dbe6bce420", "Sure. You can be on my team.": "824310d916", "Thank you. Which side should I play on?": "3415cfd697", "Play on the left side.": "26df5e91fd", "Okay. I am ready to play.": "f949504d42", "The break is over. Let us go back.": "6814d8fa4f", "That was fun. Thank you for the game.": "2292490295"});
    Object.assign(AUDIO_MAP, {"Yes? What do you need?": "9bec72db81", "May I leave the class for a moment?": "b0334d08bd", "Why do you need to leave?": "f373501156", "I need to go to the bathroom.": "b3985dab2c", "Yes, you may go. Come back quickly.": "0d9bbcd6df", "Thank you. I will come back quickly.": "6bda262e46", "Welcome back. Please sit down.": "ee78df13f0", "Thank you, teacher. I am sorry for the delay.": "6a64b98217"});
    Object.assign(AUDIO_MAP, {"Today we have presentations. Who wants to start?": "359f86e8d6", "I would like to start, please.": "c1e12b3ef4", "Please come to the front. What is your topic?": "ec09b95cab", "My topic is my favorite animal.": "35cd069423", "Please begin when you are ready.": "7983d88007", "Good morning, everyone. I will talk about the camel.": "ed9d2e7e16", "Very good. Thank you for the presentation.": "d9239a1b84", "Thank you. Does anyone have a question?": "eca7137e92"});
    Object.assign(AUDIO_MAP, {"Do you have any questions about the lesson?": "983693c78f", "Yes, I do not know this word.": "81e3d3963b", "Which word do you mean?": "a35f8cef0e", "I mean the word on the board.": "0b0ad0b04c", "This word means a small house. Is it clear?": "e4aa7b5c8d", "Yes, thank you. Can you say it again?": "6333dbc2ce", "Of course. Please write it in your notebook.": "7ec2ae1943", "Okay. I will write it now.": "8ac9a999ea"});
    Object.assign(AUDIO_MAP, {"Please hand in your homework.": "cf0ec2a9ea", "I forgot my homework at home.": "9e7177b14d", "Can you bring it tomorrow?": "f2c353a928", "Yes, I will bring it tomorrow.": "4904b64dba", "Okay, but do not forget again.": "d308f79056", "I am sorry. I will not forget.": "4ca6723a35", "Did you finish all the questions?": "eb7d3b633d", "Yes, I finished all of them.": "95c49eeb30"});
    Object.assign(AUDIO_MAP, {"Here is your test paper.": "edb2060276", "Thank you. What is my score?": "5b12c34f41", "You got nine out of ten.": "afa17e0df4", "I am very happy with that.": "8b8c1cc466", "Your friend studied hard too.": "6dd1e13187", "I hope he did well.": "d737dc9ff0", "Keep up the good work.": "72b86e28f8", "I will study hard next time.": "c1f4bd826e"});
    Object.assign(AUDIO_MAP, {"Hi. Did you miss something yesterday?": "dc62cc156a", "Yes, I was absent. Can I copy your notes?": "300655cedb", "Sure. Here is my notebook.": "59f9d7a556", "Thank you very much. I will give it back today.": "1f043d6db7", "Can you read my handwriting?": "f987626b33", "How long will you need it?": "f0f5dc8498", "I will need it for one hour.": "13277dbe27"});
    Object.assign(AUDIO_MAP, {"Open your books to page twenty.": "301e39d71f", "Sorry, which page did you say?": "4aef1ac49c", "Page twenty. Do you have your book?": "71822566c1", "No, I left my book at home.": "fa8db23e86", "You can share with your neighbor.": "b70baf09fd", "May I share your book, please?": "3f8ddacc88", "Of course. Sit closer to me.": "09ccd8efcb", "Thank you. This is very kind.": "34e73ce2dd"});
    Object.assign(AUDIO_MAP, {"Excuse me. What is our next class?": "74a95dd874", "Our next class is science.": "62be1903f7", "Where is the science class?": "3637da094d", "It is in room twelve.": "056ed90e30", "When does the class start?": "ef12870f94", "It starts in five minutes.": "9c6e3a2183", "We should go now.": "b33890e975", "Yes, let us go together.": "44562fbf11"});
    Object.assign(AUDIO_MAP, {"You are in a group with Omar and Adam. Please start.": "6a5bf45d6d", "Let us choose a topic first.": "2cfc6af230", "I think we should write about our city.": "f169b04c99", "That is a good idea.": "bce6d202f4", "Who will write the first part?": "9fb2e07fb8", "I can write the first part.": "a31eab137d", "Good. Adam will draw a picture.": "399a9931ff", "Great. We will finish on time.": "7bf185952f"});
    Object.assign(AUDIO_MAP, {"Let us clean the classroom before we go.": "05a6ab1485", "What can I do to help?": "55bf30c351", "Please pick up the paper from the floor.": "a2573fbb76", "Okay. Where is the trash can?": "6e9824150b", "It is next to the door.": "e63f8e5adc", "I found it. I will throw it away.": "20a0641ac8", "You are welcome. The room looks clean.": "00b1862f1f"});
    Object.assign(AUDIO_MAP, {"We need a class leader. Who has an idea?": "df0a1cc482", "I think Youssef is a good choice.": "21adea83f1", "Why do you think so?": "fc589bdcf4", "He is kind and he helps everyone.": "7677411cb8", "Let us vote. Raise your hand.": "94140bb1b1", "I vote for Youssef.": "ff7f6c788c", "Youssef is our new leader.": "56f6cd6271", "Congratulations, Youssef.": "56ccec8c09"});
    Object.assign(AUDIO_MAP, {"I brought some dates. Do you want one?": "83489961d9", "Yes, please. They look delicious.": "25439beb85", "Did you bring a snack today?": "3c14ab2ffe", "Yes, I have a sandwich.": "528e3242f8", "Would you like to share?": "4d60d58371", "Sure. We can eat together.": "9cb5034b1a", "This is a nice break.": "b7d3365953", "I agree. Thank you for sharing.": "3f1ecfbb4e"});
    Object.assign(AUDIO_MAP, {"Who can read the next paragraph aloud?": "20821f8879", "I can read it, please.": "7efc978c48", "Go ahead. Read slowly and clearly.": "80564fd88c", "Okay. I will read slowly.": "0bd578db8d", "Do you need help with a word?": "c822638236", "Yes, how do I say this word?": "419b1fd803", "It is said like this. Try again.": "5e2933e12a", "Thank you. Now I understand.": "4148a62e23"});
    Object.assign(AUDIO_MAP, {"Take out a pen and a sheet of paper.": "48679714cf", "I am ready. Please begin.": "0c0c241133", "The sun is bright today.": "5c44157eba", "Sorry, can you repeat that?": "c59be9b6a1", "The sun is bright today. Did you write it?": "72513dac65", "Yes, I wrote it. Thank you.": "c5ae91ec47", "Now check your spelling.": "1708b79bf0", "I checked it. I think it is correct.": "9785f108e9"});
    Object.assign(AUDIO_MAP, {"Today we will draw a tree.": "7deeb8771b", "May I use a pencil first?": "0ec82352a4", "Yes, start with a pencil. Then add colors.": "e47e57b172", "Which color should I use for the leaves?": "d25a85d9ed", "Use green for the leaves.": "f78d6ee293", "Good idea. I will use green.": "a12a7cf858", "That is a beautiful tree.": "75e5dd8143", "Thank you. I worked hard on it.": "67e6938561"});
    Object.assign(AUDIO_MAP, {"Look at the map. Can you find Egypt?": "d1f7d3e7ce", "Yes, it is in Africa.": "9e5a05c3ea", "Good. Which sea is next to Egypt?": "92fa3e229b", "The Mediterranean Sea is to the north.": "2f75de4236", "Is there another sea?": "3688484986", "Yes, the Red Sea is to the east.": "7e34da2f12", "Excellent. You know the map well.": "80b5fea490", "Thank you. I like geography.": "e217c07028"});
    Object.assign(AUDIO_MAP, {"Tomorrow we are going to the museum.": "a9dbd8d5f6", "What time should I come?": "438d8b0b5b", "Please come at eight in the morning.": "fd7ec8020c", "Where will we meet?": "53766d6b0b", "We will meet at the school gate.": "8a9dc7ca37", "Do I need to bring money?": "252b4bdceb", "No, the ticket is free for students.": "1eb426833a", "Great. I am excited about the trip.": "f4b7a19ddf"});
    Object.assign(AUDIO_MAP, {"The school day is over. Do not forget your homework.": "657f3365a2", "I have it in my bag.": "1f540813cb", "Good. Do you have a way home?": "eb2282121e", "Yes, my father will pick me up.": "6622acec1d", "Please walk carefully outside.": "888831fb3c", "I will. See you tomorrow.": "52cebce57b", "Goodbye. Have a nice afternoon.": "62d5b43c7d", "Thank you. You too, teacher.": "0408a43d88"});
    Object.assign(AUDIO_MAP, {"Hi. I am new here. My name is Karim.": "683efbef58", "Nice to meet you. I am Ali.": "f88716c3c7", "Which class are you in?": "5da4efd001", "I am in class four.": "38c9840b5f", "Me too. Can we sit together?": "df5e813a7e", "Yes, you can sit next to me.": "35983ef7c8", "Thank you. I do not know anyone yet.": "9828773cc9", "Do not worry. I will help you.": "9647c7addd"});
    Object.assign(AUDIO_MAP, {"Next week is sports day. Who wants to run?": "49d6f86c2f", "I want to run in the race.": "345b7d4d59", "Great. Do you run fast?": "ed94866b8f", "Yes, I practice every day.": "8ba6c49042", "Remember to drink water before the race.": "9dcfab841a", "Thank you. I will bring a bottle.": "62f1faba0b", "Good luck on sports day.": "009e495048"});
    Object.assign(AUDIO_MAP, {"You look worried. What is wrong?": "83eddd2959", "I forgot my lunch at home.": "426bff221d", "Do not worry. I have extra food.": "3406a9138c", "Really? That is very kind of you.": "62d50446c7", "Do you like cheese sandwiches?": "7d6cf14509", "Yes, I like them a lot.": "7f510142c8", "Here you go. Enjoy your lunch.": "dd1a745027", "Thank you. I will bring you lunch tomorrow.": "65eee26c47"});
    Object.assign(AUDIO_MAP, {"These bags are very heavy. Can you help me?": "34f88a67dc", "Of course. Let me carry one of them.": "d18c90c65d", "Thank you so much. They are full of books.": "6c26cbd11c", "No problem. Do you live in this building?": "148d880033", "Yes, I live on the fourth floor.": "90896fcdcc", "I live on the second floor. I can help you up the stairs.": "692d8583a0", "That is very kind of you.": "b420d07076", "You are welcome. I will bring them to your door.": "adbdd94655"});
    Object.assign(AUDIO_MAP, {"It is raining hard. Do you have an umbrella?": "741607bdc1", "No, I forgot mine at home.": "ad6a545255", "You can share mine. I am going the same way.": "e694913c72", "Is your house far from here?": "d6207c126a", "No, it is only ten minutes on foot.": "c848e408bb", "Then we can walk together.": "61bb609da5", "Perfect. Let us go before it gets worse.": "8f1f6f7f3a"});
    Object.assign(AUDIO_MAP, {"Good morning. I would like two loaves of bread, please.": "344ad00f5b", "Yes, a bag of small cakes, please.": "a8025e6357", "That will be twenty pounds.": "217714e816", "Here is your change, and your bread.": "dc7184591b", "Thank you very much. Have a good day.": "8d8693a394"});
    Object.assign(AUDIO_MAP, {"Excuse me. Is this your phone?": "cdc5880b9d", "Oh, yes. Thank you so much.": "0fc1244e42", "You are welcome. I found it on the bench.": "53d195fdb8", "I was looking for it everywhere.": "6511b4bf5f", "You should keep it in your bag.": "29873fbd21", "You are right. I will be more careful.": "17cb4f7266", "Take care. Have a nice day.": "27ef0fbde4"});
    Object.assign(AUDIO_MAP, {"I am looking for a pair of black shoes.": "c7d04b8cfb", "I wear size forty-two.": "f964c9e909", "Please try these. They are new.": "f076099571", "They are very comfortable. I will take them.": "560790ae37", "That is a good choice.": "5216b43260", "Thank you. How much are they?": "df9c1396a3"});
    Object.assign(AUDIO_MAP, {"Can I borrow your English book, please?": "089f10a2d3", "Of course. Do you need it today?": "b9d65e634d", "Yes, I need it for my homework.": "c0ff89354c", "Sure. Please bring it back on Sunday.": "840695e419", "I will bring it back on Sunday.": "f427e255d8", "Take good care of it.": "93200d00eb", "I promise. Thank you very much.": "1f4f506ef4"});
    Object.assign(AUDIO_MAP, {"Today we will plant a tree in the garden.": "5743500361", "That sounds great. How can I help?": "eb106ef664", "Please bring the small shovel.": "c23a22e735", "Here it is. Where should I dig?": "914e328a3e", "Dig a hole near the wall.": "46db02af90", "Now what does the tree need?": "53851e3513", "It needs water every day.": "13a86b0847", "I will water it every morning.": "5b936a7db2"});
    Object.assign(AUDIO_MAP, {"Welcome to the repair shop. What is the problem?": "3469490759", "My bicycle tire is flat.": "04b1bc31b1", "Let me check it. It will take one hour.": "bb9d24a417", "That is fine. Can I come back later?": "a4ebd10e66", "Yes, come back at five o'clock.": "bcafd96fa5", "Great. I will be here at five.": "1c1b5fdffe", "It will be ready for you.": "c3bd0058ff"});
    Object.assign(AUDIO_MAP, {"Good morning. Would you like to help me water the plants?": "f8cca26855", "Of course. How much water does each plant need?": "49fc9a199f", "One small cup is enough for each plant.": "c2ada318e8", "Do they need water every day?": "a000e86c42", "No, only twice a week. Please remember when I travel.": "6783767be5", "I will remember. Do not worry.": "b1e994cc5b", "You are a good helper.": "0187bc6ba5", "Thank you. I like helping you.": "d0cfc555f9"});
    Object.assign(AUDIO_MAP, {"I would like to send this package to Alexandria.": "104dc9e17d", "Please put it on the scale.": "c8af2cc3a3", "Here you go. How much is it?": "27cb11dacd", "It is thirty pounds. It will arrive in three days.": "e19d01c888", "That is fine. Here is the money.": "5f2092135c", "Here is your receipt. Keep it safe.": "a328eb1679"});
    Object.assign(AUDIO_MAP, {"Look at those birds near the fountain.": "654fcbca62", "They are beautiful. What are they eating?": "cac12a0095", "They are eating small pieces of bread.": "4bb985014d", "Can I give them some bread too?": "a158956418", "Yes, but only a little. Too much is not good for them.": "c3117dfb22", "I understand. I will give them a little.": "0c44398e9e", "Look, they are coming closer.": "35853a3005", "They are not afraid of us.": "2e8303dab1"});
    Object.assign(AUDIO_MAP, {"Can you help me set the table?": "cdf0d30423", "Sure. How many plates do we need?": "c9bf15adb0", "We need five plates. Your uncle is coming too.": "23f4b6321c", "Okay. Where are the spoons and forks?": "0dcc20528b", "They are in the drawer next to the sink.": "2bc66cbf34", "Found them. Should I bring the water too?": "9ff326f87d", "Yes, please. Then we can eat together.": "61038f9d89", "Good idea. I am very hungry.": "1018b52441"});
    Object.assign(AUDIO_MAP, {"The car is very dirty. Can you help me wash it?": "0ac1441f9b", "Of course. Where is the bucket?": "a7f1675803", "It is next to the garden hose.": "dae61d6bbb", "Got it. Should I start with the windows?": "dc7f4a52a8", "Yes, and then we will do the doors.": "2a72420877", "Alright. The water is a little cold.": "d596f483f0", "Do not worry. Soon it will be clean and shiny.": "fd7b6ecca2", "Great. I like helping you.": "ab7190c547"});
    Object.assign(AUDIO_MAP, {"Fresh fruit! What would you like today?": "a4bf485c89", "Of course. Do you want some apples too?": "891df8354d", "Yes, are they sweet?": "77a7e24f6c", "Yes, they are very sweet and fresh.": "0fee9ecf4a", "Then I will take half a kilo.": "7b868e3c38", "Here you are. That is twenty-five pounds.": "57093b9043", "Here is the money. Thank you.": "1794946625"});
    Object.assign(AUDIO_MAP, {"Welcome to the library. Are you looking for something?": "199b063363", "Yes, I am looking for a book about space.": "1e545ea3ab", "We have a few. They are on the second shelf.": "4a79e190a8", "Thank you. Can I read them here?": "04f4c5ec30", "Yes, but please keep your voice low.": "bac161a052", "Of course. I will be very quiet.": "26320064dc", "You can also borrow two books for one week.": "9ef80aa6ea", "That is great. I will borrow this one.": "d29831da0c"});
    Object.assign(AUDIO_MAP, {"Yes, I need three metres of this cloth.": "b88a4d9a0a", "Which colour do you want?": "bc29ae66d8", "The light blue one, please.": "967bd81c29", "Is it for a table or a window?": "341641435f", "It is for a long table.": "0e9ef76cf8", "Three metres is eighty pounds.": "d34f468c1f"});
    Object.assign(AUDIO_MAP, {"Are you free on Friday? We are having lunch at my place.": "20e8347c88", "I am sorry, I cannot come on Friday.": "ad7eee40f9", "Oh, that is a pity. Is everything all right?": "2b8b6fa5cc", "Yes, I have to work that day.": "5bdb2f4f54", "No problem. Maybe next week?": "b343e644be", "That would be great. Thank you for asking.": "657e61d8fe", "I will send you a message when we decide the day.": "3dac99f773", "Perfect. Have a good lunch on Friday.": "1fec9a86fc"});
    Object.assign(AUDIO_MAP, {"Good morning. That jacket is new in this week.": "6c16deb234", "It is four hundred pounds.": "ae08306a42", "Is there a discount on it?": "323bc372d7", "We have ten percent off this week.": "9250a50011", "That sounds good. Do you have a larger size?": "77dc82f0f3", "Let me check. Yes, here you are.": "a69b829f1d", "Thank you. Can I try it on?": "0c87d0ea7b"});
    Object.assign(AUDIO_MAP, {"You said the door does not close?": "99202a7515", "Yes, it sticks at the bottom.": "325743251a", "I can see that. The wood has swollen.": "aea01dec0f", "Can you fix it today?": "73732d91cb", "I need to take a little off the edge.": "aa24f9e3b6", "About an hour. I have the tools in the car.": "b602a618d4", "That is fine. I will be here.": "0a7aa608d3"});
    Object.assign(AUDIO_MAP, {"Welcome. We close in twenty minutes.": "e288ab36e2", "Oh, I did not know. What time do you close?": "18696b0bf1", "At eight. We open again tomorrow at nine.": "3aaf05768b", "Are you open on Friday?": "2145c8ecc1", "On Friday we open at two in the afternoon.": "07cdf4f158", "Good to know. I will come on Friday then.": "fe783f9a7f", "See you then. Have a good evening.": "c5f0801347"});
    Object.assign(AUDIO_MAP, {"Do you still have my charger?": "d79ef3fe29", "I am sorry. I lost it on the bus.": "55200f429c", "Oh no. Was it in your bag?": "0eabc8be09", "Yes, but the zip was open.": "fff4b8271c", "It is not a big problem.": "0a21ea1e22", "I will buy you a new one today.": "3b4c6cc178", "You do not have to do that.": "cd68ccebe8", "No, it is my fault. I will bring it tomorrow.": "3104672c73"});
    Object.assign(AUDIO_MAP, {"You have been looking at those two shirts for ten minutes.": "51b7472dba", "I cannot decide. What do you think?": "688941bbc6", "I think the white one suits you more.": "ea4abea6b7", "Do you really think so?": "1ea65bb56f", "Yes. It looks better with your jacket.": "4bffb8062b", "You are right. I will take the white one.": "4ebd58a265", "Good choice. It is also cheaper.": "2aa0954e7e", "That is a bonus. Thanks for your help.": "0534ae91dc"});
    Object.assign(AUDIO_MAP, {"It is raining hard. How are you going home?": "1d73895f20", "I do not know. Can you give me a lift?": "29e6d0d24b", "Of course. I am going that way anyway.": "b201763b1d", "Thank you. That saves me a lot.": "9537eb8958", "Wait for me at the gate at five.": "57ad37ad14", "No problem. I will be there.": "9ff1777d0d", "Do you have anything to carry?": "7ada3a1da3", "Just this bag. It is light.": "da9151df66"});
    Object.assign(AUDIO_MAP, {"You did not have to come to the airport.": "d0d5b34d5a", "Of course I came. Have a safe flight.": "042fb7caac", "Thank you. It is a long trip.": "b30350ddae", "Send me a message when you land.": "5aebdcda11", "I will. The flight is about four hours.": "f6e7ef7efe", "Take care of yourself.": "6a871d2c09", "You too. Say hello to your family.": "2ab03f466c", "I will. See you soon.": "8664900aaf"});
    Object.assign(AUDIO_MAP, {"You must be the new one in the office.": "d3be97bdc3", "Yes, I started today. I am Karim.": "4d77d7c8bc", "Welcome. I am Sami. I sit next to the printer.": "c4a1bb7e22", "Nice to meet you. Who do I ask about the passwords?": "8f113f6e7a", "Ask Ashraf in the next room.": "2f81c6f570", "Thank you. I will go and see him.": "81e7ee7608", "If you need anything, just ask.": "5cee80f885", "That is kind of you. Thanks a lot.": "0aff83b36a"});
    Object.assign(AUDIO_MAP, {"Do you have the report for me?": "8b803fa8c6", "Yes, I finished it this morning.": "06174a4cad", "Good. Did you add the sales numbers?": "33c2ad206d", "Yes, they are on the last page.": "046f128484", "I will read it after lunch.": "73e1dfd8c8", "Take your time. Tell me if anything is missing.": "8718dbb8c0", "I will. Nice work.": "2bbf22b24f", "Thank you. I am glad you like it.": "877922ab28"});
    Object.assign(AUDIO_MAP, {"It was good, thank you. And thank you for the parcel.": "7821cf6f39", "It was nothing. The man came on Tuesday.": "75b10ad147", "I am grateful. You saved me a trip.": "68f51cd8c4", "Do not mention it. It was easy.": "39b85996a3", "Please take some dates. I brought them for you.": "b5c081bc6d", "That is kind. You did not have to.": "8c46c2a23e", "It is the least I can do.": "bb07795552"});
    Object.assign(AUDIO_MAP, {"This one is very good. It has a two-year warranty.": "cc4ffc57b5", "What does the warranty cover?": "6b8c63b54d", "Any problem with the machine itself.": "d173b5814c", "And if it breaks, where do I go?": "7017745a8b", "Bring it here with the receipt.": "38dabb831b", "Do I need the box as well?": "5fe5b825ec", "The box is better, but the receipt is enough.": "db4491bf65", "Good. I will keep both.": "409d80f58e"});
    Object.assign(AUDIO_MAP, {"I want to renew my car insurance.": "830f56d562", "Do you want the same cover as last year?": "66dffae96e", "Yes, but tell me the price first.": "4075be849b", "It is one thousand two hundred pounds.": "6602cd6959", "Is there a cheaper option?": "1a6192bc57", "Yes, but the cover is smaller.": "79168d6037", "I will take the first one then.": "49dc1ecc23"});
    Object.assign(AUDIO_MAP, {"Good evening. Where are you flying today?": "cbbef8f737", "I am flying to Dubai.": "17470cafd0", "How many bags are you checking in?": "ebbbf60a77", "Just one bag, please.": "6ce8583b6f", "Please put your bag on the scale.": "73ba7cf1e3", "Can I keep this small bag with me?": "600d0419ce", "Here is your boarding pass.": "7ab8b53010", "Thank you. Which gate is it?": "fac7d54055"});
    Object.assign(AUDIO_MAP, {"Oh, you did not have to bring anything.": "9f8f4dfaa3", "I wanted to thank you for your help.": "bda6af5542", "It was nothing, really.": "ba4aa63741", "You saved me that day.": "4410d7d511", "Come in, I just made tea.": "14e69d184a", "Only if you let me help you.": "cc0b5fd16a", "Sit down, please.": "82e3f570a0", "Thank you. I cannot stay long.": "bf175185e6"});
    Object.assign(AUDIO_MAP, {"You look worried. Is everything all right?": "9490f87266", "I need to leave early today.": "29d1730c16", "What time do you have to go?": "59b7864027", "At four. Can you cover my shift?": "d9d37ef4a7", "I can, but I finish at three.": "26c9ef3371", "That is still fine for me.": "e529ede1ee", "All right, go ahead.": "318485cd8f", "Thank you. I owe you one.": "6dfdee3826"});
    Object.assign(AUDIO_MAP, {"What is wrong with it?": "b59112ca4a", "The screen is cracked and it will not charge.": "5df64e2734", "It will take two days.": "6d2ef044a7", "Can you do it today?": "ce0df2ee69", "Today is more expensive.": "ae1eb74dbe", "How much more?": "dbfb934d10", "Fifty pounds more.": "318a27115d", "Fine. Please call me when it is ready.": "9b05599686"});
    Object.assign(AUDIO_MAP, {"What happened?": "e9ef659a9f", "I locked myself out of my flat.": "b779af6589", "Do you have a spare key?": "bc3a9fdb2a", "My brother has one, but he is not in Cairo.": "d7c1c124a2", "I can open it for you.": "cd51d324ce", "How much will that cost?": "1fecffde16", "One hundred pounds.": "b8d5bdb0b6", "That is fine. Please come now.": "6afba03ac1"});
    Object.assign(AUDIO_MAP, {"It is not working again.": "d14d5cc250", "Did you put water in it?": "a855f482b4", "Yes, I did.": "f343a75029", "Then let me check the plug.": "8c443a5e0b", "Be careful, it is hot.": "0247463f96", "I will wait a minute.": "b4ecee65b2", "There, it works now.": "445cdc3f09", "Great. I owe you a coffee.": "ea682c5961"});
    Object.assign(AUDIO_MAP, {"Are you leaving at the end of the month?": "0414f523a0", "Yes, I am moving out on Friday.": "32ee91bc2a", "The flat looks fine.": "a259d43a20", "So can I have my deposit back?": "f251ea1c8f", "I need to check the water heater first.": "6a8d62bdeb", "It works fine. I checked it yesterday.": "e7ac5c6f89", "All right, I will send it tomorrow.": "f7bb49ea04", "Thank you. Please send it to my new address.": "2bd81e4402"});
    Object.assign(AUDIO_MAP, {"It is in good condition.": "7e81e7bb8c", "Can I try it first?": "ec7b5e5995", "Of course. Go around the block.": "5961471e3e", "The brakes are a little weak.": "8db0ffb094", "I can fix them for you.": "b43251040c", "How much would that cost?": "79aeb6e6b8", "Two hundred pounds.": "aff33035ce", "Then I will take it.": "bb8272c718"});
    Object.assign(AUDIO_MAP, {"What kind of phone do you have?": "2d39bc4c33", "It is a small one with a USB-C port.": "f282479b05", "This charger works with it.": "b9b1f39113", "How long is the cable?": "f19482f65b", "Two metres.": "1ed6268d9a", "That is long enough. I will take it.": "289abe3139", "Do you need a plug as well?": "4ad56fc5b5", "No, I have one at home.": "f1e6cbe43e"});
    Object.assign(AUDIO_MAP, {"Who is it for?": "5582f1a5eb", "It is for my sister. She likes reading.": "cbf00da207", "How about this lamp?": "ead44fbf26", "That is a good idea, but it is expensive.": "30cb7c30da", "There is a cheaper one.": "b2661136aa", "Does it come in another colour?": "c23b29451b", "Yes, in blue.": "ddce918747", "Perfect. I will buy that one.": "3c4fef5bd1"});
    Object.assign(AUDIO_MAP, {"I got the job!": "3a9962fed0", "Congratulations! When do you start?": "49f0b55c2e", "Next Sunday.": "2817fb257a", "That is great news. Are you excited?": "259745ae68", "A little nervous too.": "6f9c7a72e6", "Do not worry. You will do well.": "192120e70d", "Thanks. Let's celebrate.": "4936659169", "Yes, dinner is on me.": "f46399b688"});
    Object.assign(AUDIO_MAP, {"You are late! What happened?": "4a8d0d9e8b", "The metro stopped for twenty minutes.": "89871870b5", "Again? That is the third time.": "1123dd6af8", "I know. I should leave earlier.": "6bd4e30028", "We saved you a seat.": "1b683493be", "Thanks. Did the meeting start?": "56a5cb2439", "Ten minutes ago.": "306e46ac6d", "I will apologise after it ends.": "b99dd02b81"});
    Object.assign(AUDIO_MAP, {"What would you like to watch?": "42ae9bd0f7", "Something funny, please. We have had a long week.": "70b62707e8", "This one starts at seven.": "a44aa5bbd3", "Is it in English with Arabic subtitles?": "6846515a75", "Yes, it is.": "7b21e803e8", "Then two tickets, please.": "f590d097a2", "Row F, is that all right?": "4fce81a8ef", "Perfect. Thank you.": "c264237128"});
    Object.assign(AUDIO_MAP, {"How would you like it?": "ea1c77889b", "Short on the sides and the back, please.": "eb75725b56", "And on top?": "963f5f072b", "Not too short. I like it a little long.": "6854ad26ec", "Do you want a shave too?": "2fe9339aa7", "No, thank you. Just the haircut.": "9ab2274213", "Is that all right?": "c317669ff8", "Yes, that is perfect. How much is it?": "8e88bf67d9"});
    Object.assign(AUDIO_MAP, {"Oh, hello. Is everything all right?": "fabba32cea", "Sorry to bother you. Do you have any sugar?": "29b599972d", "Of course. How much do you need?": "fa9440d313", "Just two spoons, if you have it.": "8f6a0f8214", "Thank you. I will bring it back tomorrow.": "ff32107a18", "No need, really.": "341eaad265", "No, I insist. You helped me.": "43fd539bde"});
    Object.assign(AUDIO_MAP, {"I would like a copy of my birth certificate, please.": "fe8789927c", "Do you have your ID card with you?": "0a6eea45e6", "Yes, here it is. Do I need to fill in a form?": "2d93187dc6", "Yes, this form. Write your name and address.": "b4b0daed03", "All right. How long will it take?": "946134225f", "About twenty minutes. Please wait over there.": "df9f93c7c6", "Thank you very much. I will wait over there.": "eb24397523"});
    Object.assign(AUDIO_MAP, {"I took a lot of photos on the trip.": "5e1f60e832", "Can you send them to me, please?": "34778f90e5", "Sure. All of them?": "01261a71bd", "Just five or six of the best ones.": "463c75d5fb", "All right. The internet is slow here.": "e11ac05b88", "No problem. Send them when you can.": "07517ce6a5", "I sent them now. Did you get them?": "d9d8c2d5f8", "Yes, I got them. They are great, thank you.": "f5bdf05617"});
    Object.assign(AUDIO_MAP, {"Not really. I cannot finish the assignment by Sunday.": "f1c223bc8b", "Why? It is only two pages.": "207f9cf542", "I know, but I have two exams this week.": "863f2d6398", "I see. What do you want to do?": "23a9ca25d5", "Can I have two more days, please?": "48c06561c8", "All right. Send it by Tuesday.": "80ff0600ce", "Thank you. I will send it on Tuesday morning.": "0a5d6aa68e"});
    Object.assign(AUDIO_MAP, {"Oh, hi. I did not expect you today.": "a87658498b", "I came to give you back the money I borrowed.": "01d3827244", "There was no hurry, really.": "0895299376", "I know, but I do not like to keep it long.": "42dce35b7c", "Thank you. Are you sure you do not need it?": "0150303a84", "Yes, I am sure. Here it is.": "ba61393f5a", "Thank you. That was fast.": "ed21f39887", "You helped me a lot. Call me if you need anything.": "548bb0f1db"});
    Object.assign(AUDIO_MAP, {"It is easy. I make it every morning.": "edd1ebabb2", "Can you show me how to make it?": "03aa724cd0", "Sure. First, boil the water.": "a1fcaa79be", "All right. How much tea do you put in?": "7f6e525692", "Two spoons for this pot.": "058ac2d727", "And how long do you leave it?": "1c34dcc3ed", "Five minutes, then add the sugar.": "a156e9f748", "Got it. I will try it tomorrow morning.": "68f7481dd1"});
    Object.assign(AUDIO_MAP, {"Support. How can I help you?": "8280fbeab1", "Hello. I cannot log in to my account.": "161c008bac", "What happens when you try?": "f84a74662d", "It says my password is wrong.": "57a0fd2978", "All right. I will send a code to your phone.": "f4a41631b8", "Thank you. How long does the code take?": "7032b90d06", "A minute. Then change your password.": "a59a235aa0", "All right. I will do it now.": "044b14ba4c"});
    Object.assign(AUDIO_MAP, {"Are you ready for the exam on Thursday?": "a8b7a47ac7", "Not yet. I still have two chapters to read.": "4dfab0d79c", "Do you want to revise together?": "c9ebb1580d", "Yes, that would help a lot.": "4cd35f71e7", "Let us meet at the library at five.": "fbbc0ffaf5", "Five is good. Can you bring your notes?": "159d37c73d", "Sure. I will bring them.": "698bf4baf1", "Thank you. See you at five.": "24b003c272"});
    Object.assign(AUDIO_MAP, {"Can I help you with anything?": "402ac4bde9", "Yes, I like this jacket, but I do not have enough money today.": "a775d01208", "Do you want to pay part of it now?": "9cf632475c", "Can you keep it for me until tomorrow?": "0eb93fe92b", "Sure. We can hold it for one day.": "9714418be0", "Great. What time do you close?": "4094a84118", "At nine. Ask for me. My name is Ahmed.": "881109193a", "Thank you, Ahmed. I will come before nine.": "573e771b4e"});
    Object.assign(AUDIO_MAP, {"I bought this shirt here yesterday, but it is too small.": "bd18483a07", "Do you have the receipt with you?": "f71fa6a7f4", "Yes, here it is. Do you have a larger size?": "806cd29f37", "We have it in large. Would you like to try it on?": "0fa625b976", "Yes, please. Where is the fitting room?": "42c7058fc8", "It fits you well. Take it to the counter and they will exchange it.": "11f0307c99", "Thank you for your help. Do I need to pay anything?": "8689c97b6c"});
    Object.assign(AUDIO_MAP, {"I want to send this parcel to Alexandria.": "44b06257a8", "Do you want it by express or normal post?": "69320a54ec", "Normal post is fine. How much does it cost?": "65d4fa40cf", "It costs forty pounds. Please write the address here.": "2919c03398", "Do I need to write my phone number too?": "e22b2ccc2d", "Yes, and keep this receipt. It has the tracking number.": "400ca65443", "Thank you. How long will it take to arrive?": "9c5d77f89f"});
    Object.assign(AUDIO_MAP, {"Oh, hello. Is everything okay?": "7bd9f9314c", "I am travelling next week, and I need a favour.": "52a39ddcea", "Sure. What do you need?": "6996886c8b", "Can you water my plants while I am away?": "eac015a58e", "Of course. How many days will you be away?": "6b140cd721", "Only five days. I will be back on Friday.": "49c3ce4e0e", "No problem. Leave the key with me.": "526310788c", "Thank you. I will bring it to you tomorrow.": "bd28598876"});
    Object.assign(AUDIO_MAP, {"My phone fell down, and the screen is broken.": "9aabc69d0f", "When did that happen?": "1fac6b9d68", "This morning, but it still works.": "15f7c432c2", "I can fix it, but I need one day.": "fa50259692", "About six hundred pounds. Leave it with me until tomorrow.": "65e8b7e8d1", "That is fine. Can I have a receipt, please?": "6ccdf2795b"});
    Object.assign(AUDIO_MAP, {"Yes, I am looking for a book about history.": "d6036b6357", "We have a few. Do you have a library card?": "61aa710209", "Not yet. How can I get one?": "8d716ad095", "Bring your ID and we will make one for you today.": "c3bb2a1fbf", "Great. How long can I keep the book?": "645ef14234", "For two weeks. Please return it on time.": "dbd8ad0da1", "I will. Thank you for your help.": "1bcd4fd277"});
    Object.assign(AUDIO_MAP, {"The air conditioner in my flat is not working.": "a5d51458fc", "I am sorry about that. Did you check the remote?": "7623d9e62b", "Yes, I did. I think the machine is broken.": "ef50573645", "I will send someone to look at it tomorrow.": "a9cad1b60a", "What time will he come?": "be68d3c1ba", "Around ten in the morning. Call me if he is late.": "9cced956e4", "Sure. Thank you for your help.": "1933fe2b00"});
    const Speech = (function () {
        const synth = 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
        const ok = true;
        let voice = null, current = null, clip = null;
        function pick() {
            try {
                const vs = speechSynthesis.getVoices();
                voice = vs.find((v) => /^en[-_]US/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || null;
            } catch (e) { voice = null; }
        }
        if (synth) { pick(); try { speechSynthesis.addEventListener('voiceschanged', pick); } catch (e) { /* older engines */ } }
        const msg = el('p', 'audio-msg'); msg.setAttribute('aria-live', 'polite'); msg.hidden = true;
        document.body.appendChild(msg);
        let mt = 0;
        function say(t) { msg.textContent = t; msg.hidden = false; clearTimeout(mt); mt = setTimeout(() => { msg.hidden = true; }, 4500); }
        function noVoice() { try { return speechSynthesis.getVoices().length > 0 && !voice; } catch (e) { return true; } }
        function clean(t) { return String(t).replace(/\.\.\.|\u2026/g, '').replace(/\s+/g, ' ').trim(); }
        function done(button) { if (button) button.classList.remove('playing'); if (current === button) current = null; }
        function stop() {
            if (clip) { try { clip.pause(); } catch (e) { /* ignore */ } clip = null; }
            if (synth) { try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } }
            if (current) { current.classList.remove('playing'); current = null; }
        }
        function synthSpeak(text, slow, button) {
            if (!synth) { say('ماقدرناش نشغّل الصوت على الجهاز ده.'); return; }
            if (noVoice()) { say('جهازك مفيهوش صوت إنجليزي. جرب متصفح تاني أو نزّل صوت إنجليزي من إعدادات الجهاز.'); return; }
            try {
                const u = new SpeechSynthesisUtterance(clean(text));
                u.lang = 'en-US'; if (voice) u.voice = voice; u.rate = slow ? 0.55 : 0.9;
                u.onstart = () => { if (button) { button.classList.add('playing'); current = button; } };
                u.onend = () => done(button);
                u.onerror = (e) => { done(button); if (e && e.error && e.error !== 'canceled' && e.error !== 'interrupted') say('ماقدرناش نشغّل الصوت على الجهاز ده.'); };
                speechSynthesis.speak(u);
            } catch (e) { say('ماقدرناش نشغّل الصوت على الجهاز ده.'); }
        }
        function speak(text, slow, button) {
            const was = current === button && button.dataset.rate === (slow ? 's' : 'n');
            stop(); if (was) return;
            if (button) button.dataset.rate = slow ? 's' : 'n';
            const id = AUDIO_MAP[clean(text)];
            if (!id) { synthSpeak(text, slow, button); return; }
            try {
                const a = new Audio('audio/' + id + (slow ? '-s' : '-n') + '.mp3');
                clip = a; current = button; if (button) button.classList.add('playing');
                a.addEventListener('ended', () => { if (clip === a) clip = null; done(button); });
                a.addEventListener('error', () => { if (clip === a) clip = null; done(button); synthSpeak(text, slow, button); });
                const pr = a.play();
                if (pr && pr.catch) pr.catch(() => { if (clip === a) { clip = null; done(button); synthSpeak(text, slow, button); } });
            } catch (e) { done(button); synthSpeak(text, slow, button); }
        }
        return { ok: ok, speak: speak, stop: stop };
    })();
    function speakBtn(text, slow) {
        if (!Speech.ok) return null;
        const b = el('button', 'speak' + (slow ? ' slow' : ''));
        b.type = 'button';
        b.setAttribute('aria-label', slow ? 'اسمع الجملة ببطء' : 'اسمع الجملة بالإنجليزي');
        b.title = slow ? 'ببطء' : 'اسمع';
        b.innerHTML = slow
            ? '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 14h3l4 3V7L7 10H4z" fill="currentColor"/><path d="M15 9l5 6M20 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg><span>ببطء</span>'
            : '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>';
        b.addEventListener('click', () => Speech.speak(text, !!slow, b));
        return b;
    }
    function phraseLine(p) {
        const row = el('div', 'phrase-line');
        row.appendChild(enSpan(p.en));
        const sb = speakBtn(p.en); if (sb) row.appendChild(sb);
        if (p.pr) row.appendChild(el('span', 'pron', p.pr));
        if (p.ar) row.appendChild(el('span', 'meaning', p.ar));
        return row;
    }
    function section(label, heading) {
        const g = el('section', 'group');
        if (label) g.appendChild(el('p', 'group-label', label));
        if (heading) g.appendChild(el('h2', null, heading));
        return g;
    }
    function pageHead(title, sub) {
        const h = el('header', 'page-head');
        const t = el('h1', null, title); t.id = 'page-title'; t.tabIndex = -1;
        h.appendChild(t);
        if (sub) h.appendChild(el('p', 'page-sub', sub));
        return h;
    }
    function bar(pct) { const b = el('div', 'bar'); const f = el('div', 'bar-fill'); f.style.width = Math.max(0, Math.min(100, pct)) + '%'; b.appendChild(f); return b; }
    function ring(pct, label) { const r = el('div', 'ring'); r.style.setProperty('--p', String(pct)); r.setAttribute('role', 'img'); r.setAttribute('aria-label', label); r.appendChild(el('span', null, pct + '%')); return r; }
    function stat(value, label) { const s = el('div', 'stat'); s.appendChild(el('p', 'stat-v', String(value))); s.appendChild(el('p', 'stat-l', label)); return s; }
    function cols(main, side) { const c = el('div', 'cols'); c.appendChild(main); if (side) c.appendChild(side); return c; }
    function panel(title) { const p = el('aside', 'panel'); if (title) p.appendChild(el('h3', null, title)); return p; }

    /* ---------- step flow (one question at a time, instant correction) ---------- */
    const flowLabels = { next: 'الخطوة اللي بعدها', prev: 'السابق', finish: 'إنهاء الدرس', correct: 'إجابة صحيحة', wrong: 'مش دي، اقرا ليه', retry: 'حاول تاني' };
    function stepFlow(container, steps, labels, opts) {
        opts = opts || {};
        let index = 0;
        const firstTries = [];
        const orders = steps.map((s) => shuffle(s.choices.map((_, i) => i)));
        container.innerHTML = '';
        const flow = el('div', 'flow');
        container.appendChild(flow);

        function render() {
            const step = steps[index];
            let picked = null, showHint = false;
            flow.innerHTML = '';
            if (opts.onStep) opts.onStep(index, steps.length);
            flow.appendChild(el('p', 'counter', 'خطوة ' + (index + 1) + ' من ' + steps.length));
            if (steps.length > 1) flow.appendChild(bar(((index + 1) / steps.length) * 100));
            if (step.tag && opts.showTag) flow.appendChild(el('p', 'tag', step.tag));
            flow.appendChild(mixedEl('p', 'scene', step.scene));
            if (step.them) {
                const bubble = el('div', 'them');
                bubble.appendChild(enSpan(step.them));
                const sbar = el('div', 'speak-bar');
                const s1 = speakBtn(step.them), s2 = speakBtn(step.them, true);
                if (s1) { sbar.appendChild(s1); sbar.appendChild(s2); bubble.appendChild(sbar); }
                if (step.themAr) {
                    const toggle = btn('الترجمة بالعربي', 'translate');
                    toggle.className = 'translate';
                    const hint = el('p', 'them-ar', step.themAr);
                    hint.hidden = true;
                    toggle.addEventListener('click', () => {
                        showHint = !showHint; hint.hidden = !showHint;
                        toggle.textContent = showHint ? 'اخفي الترجمة' : 'الترجمة بالعربي';
                    });
                    add(bubble, toggle, hint);
                }
                flow.appendChild(bubble);
            }
            const choicesBox = el('div', 'choices');
            const feedback = el('div', 'feedback');
            feedback.setAttribute('aria-live', 'polite');
            orders[index].forEach((origIdx) => {
                const b = el('button', 'choice');
                b.type = 'button';
                b.appendChild(enSpan(step.choices[origIdx]));
                b.addEventListener('click', () => {
                    picked = origIdx;
                    if (firstTries[index] === undefined) {
                        firstTries[index] = (origIdx === step.correct);
                        if (opts.onAnswer) opts.onAnswer(step, firstTries[index]);
                    }
                    Array.from(choicesBox.children).forEach((c, j) => {
                        const o = orders[index][j];
                        c.classList.remove('is-correct', 'is-wrong', 'is-idle');
                        if (o === step.correct) c.classList.add('is-correct');
                        else if (o === picked) c.classList.add('is-wrong');
                        else c.classList.add('is-idle');
                        c.disabled = (step.correct === picked);
                    });
                    feedback.innerHTML = '';
                    const ok = picked === step.correct;
                    const note = el('div', 'callout ' + (ok ? 'note' : 'warning'));
                    add(note, el('p', 'callout-title', ok ? labels.correct : labels.wrong), mixedEl('p', null, step.explain));
                    feedback.appendChild(note);
                    if (ok && step.phrase && step.phrase.en) {
                        const keep = el('div', 'keep');
                        add(keep, el('p', 'keep-label', 'افتكر الجملة دي'), phraseLine(step.phrase));
                        feedback.appendChild(keep);
                    }
                    const actions = el('div', 'actions');
                    if (ok) {
                        const last = index === steps.length - 1;
                        const nb = btn(last ? labels.finish : labels.next, 'primary', () => {
                            if (last) opts.onFinish && opts.onFinish(firstTries.filter(Boolean).length, firstTries.slice());
                            else { index++; render(); }
                        });
                        actions.appendChild(nb);
                        setTimeout(() => nb.focus({ preventScroll: true }), 0);
                    } else {
                        actions.appendChild(btn(labels.retry, 'secondary', () => {
                            picked = null;
                            Array.from(choicesBox.children).forEach((c) => { c.classList.remove('is-correct', 'is-wrong', 'is-idle'); c.disabled = false; });
                            feedback.innerHTML = '';
                        }));
                    }
                    feedback.appendChild(actions);
                });
                choicesBox.appendChild(b);
            });
            add(flow, choicesBox, feedback);
            if (index > 0) { const nr = el('div', 'actions'); nr.appendChild(btn(labels.prev, 'ghost', () => { index--; render(); })); flow.appendChild(nr); }
        }
        render();
    }



    /* ---------- common mistakes (Arabic speakers) ---------- */
    const MISTAKES = [{"t": "الفعل to be ناقص", "why": "بالعربي بنقول «أنا جاهز» من غير فعل. في الإنجليزي لازم am / is / are.", "bad": "I ready for the trip.", "good": "I'm ready for the trip."}, {"t": "نسيان a قبل الاسم المفرد", "why": "مفيش في العربي أداة نكرة. في الإنجليزي الاسم المفرد المعدود زي headache بياخد a أو an قبله.", "bad": "I have headache.", "good": "I have a headache."}, {"t": "ترتيب السؤال", "why": "مينفعش نسيب ترتيب الجملة الخبرية ونرفع الصوت بس. لازم فعل مساعد زي are أو does قبل الفاعل.", "bad": "Where you go?", "good": "Where are you going?"}, {"t": "does في السؤال", "why": "لما نسأل عن المعنى بنستخدم does مع this، والفعل mean بيرجع للأصل من غير s.", "bad": "What means this?", "good": "What does this mean?"}, {"t": "agree فعل مش صفة", "why": "«أنا موافق» بالعربي فيها صفة، لكن agree في الإنجليزي فعل لوحده. من غير am.", "bad": "I am agree with you.", "good": "I agree with you."}, {"t": "luggage مفيهاش جمع", "why": "luggage اسم مش معدود. مبنزودش عليه s ومنقولش two luggages. لو عايز العدد قول two bags.", "bad": "Where can I leave my luggages?", "good": "Where can I leave my luggage?"}, {"t": "information مفيهاش جمع", "why": "information كمان اسم مش معدود. مفيش an information ولا informations. نقول some information.", "bad": "Can you give me an information?", "good": "Can you give me some information?"}, {"t": "miss القطر مش lose", "why": "لما توصل متأخر ومتلحقش القطر أو الأتوبيس بتقول miss. منقولش lose the train بالمعنى ده.", "bad": "I lost the train.", "good": "I missed the train."}, {"t": "depend بتتبعها on", "why": "الفعل depend بيتّبع بحرف الجر on. منقولش depend of ولا depend from.", "bad": "It depends from the traffic.", "good": "It depends on the traffic."}, {"t": "allergic صفة بتتبعها to", "why": "بنقول I'm allergic to وبعدها الحاجة. مبنقولش I have allergic.", "bad": "I have allergic to nuts.", "good": "I'm allergic to nuts."}];
    function mistakesView() {
        app.innerHTML = '';
        app.appendChild(pageHead('أخطاء شائعة', 'أغلاط بتحصل كتير لما نترجم من العربي حرفيًا. شوف الغلط والصح والسبب، واسمع الجملة الصح.'));
        const wrap = el('div', 'narrow');
        MISTAKES.forEach((m) => {
            const card = el('section', 'card-box mistake');
            card.appendChild(el('h2', null, m.t));
            const bad = el('p', 'm-bad'); bad.appendChild(el('span', 'm-tag', 'غلط')); bad.appendChild(enSpan(m.bad)); card.appendChild(bad);
            const good = el('p', 'm-good'); good.appendChild(el('span', 'm-tag ok', 'صح')); good.appendChild(enSpan(m.good));
            const a = speakBtn(m.good), b = speakBtn(m.good, true);
            if (a) { good.appendChild(a); good.appendChild(b); }
            card.appendChild(good);
            card.appendChild(mixedEl('p', null, m.why));
            wrap.appendChild(card);
        });
        const acts = el('div', 'actions'); add(acts, link('تمرين رتّب الجملة', '#/build', 'btn primary'), link('رجوع للتدريب', '#/practice', 'btn secondary')); wrap.appendChild(acts);
        app.appendChild(wrap);
    }

    /* ---------- fill in the blank ---------- */
    const FILL_ITEMS = [
        { s: 'I ___ a student.', ar: 'أنا طالب.', c: ['am', 'is', 'are'], a: 0, why: 'مع I بنستخدم am: I am.' },
        { s: 'He ___ a doctor.', ar: 'هو دكتور.', c: ['am', 'is', 'are'], a: 1, why: 'مع he وshe وit بنستخدم is.' },
        { s: 'There ___ two chairs in the room.', ar: 'في كرسيين في الأوضة.', c: ['is', 'are', 'am'], a: 1, why: 'كرسيين يعني جمع، فنقول there are.' },
        { s: 'She ___ coffee every morning.', ar: 'هي بتشرب قهوة كل صباح.', c: ['drink', 'drinks', 'drinking'], a: 1, why: 'في المضارع البسيط مع he وshe وit بنزود s في الفعل: she drinks.' },
        { s: 'I ___ English every day.', ar: 'أنا بذاكر إنجليزي كل يوم.', c: ['study', 'studies', 'studying'], a: 0, why: 'مع I بنستخدم الفعل زي ما هو من غير s: I study.' },
        { s: 'I ___ to the market yesterday.', ar: 'أنا روحت السوق امبارح.', c: ['go', 'went', 'going'], a: 1, why: 'امبارح يعني ماضي، وماضي go هو went.' },
        { s: 'We are ___ the bus stop.', ar: 'إحنا عند موقف الأتوبيس.', c: ['at', 'on', 'in'], a: 0, why: 'للمكان المحدد زي موقف الأتوبيس بنقول at.' },
        { s: 'The shop opens ___ nine o\'clock.', ar: 'المحل بيفتح الساعة تسعة.', c: ['at', 'in', 'on'], a: 0, why: 'قبل الساعة بالظبط بنستخدم at: at nine o\'clock.' },
        { s: 'She is ___ home now.', ar: 'هي في البيت دلوقتي.', c: ['at', 'in', 'to'], a: 0, why: 'التعبير الثابت هو at home.' },
        { s: 'I need ___ umbrella.', ar: 'أنا محتاج شمسية.', c: ['a', 'an', 'two'], a: 1, why: 'umbrella بتبدأ بصوت حرف متحرك، فنستخدم an. وtwo محتاجة اسم جمع (two umbrellas).' },
        { s: 'Can you help ___?', ar: 'ينفع تساعدني؟', c: ['I', 'me', 'my'], a: 1, why: 'بعد الفعل بنستخدم me مش I.' },
        { s: 'How ___ is this?', ar: 'ده بكام؟', c: ['much', 'many', 'any'], a: 0, why: 'للسؤال عن السعر بنقول How much.' }
    ];
    function fillView() {
        app.innerHTML = '';
        app.appendChild(pageHead('كمّل الجملة', 'اختار الكلمة الناقصة في الجملة الإنجليزي. معنى الجملة مكتوب بالعربي تحتها.'));
        const wrap = el('div', 'narrow');
        const box = el('section', 'group card-box');
        wrap.appendChild(box); app.appendChild(wrap);
        function start() {
            const set = shuffle(FILL_ITEMS).slice(0, 8);
            let index = 0, score = 0;
            function render() {
                const it = set[index];
                let firstTry = true, solved = false;
                box.innerHTML = '';
                add(box, el('p', 'counter', 'جملة ' + (index + 1) + ' من ' + set.length));
                const sc = el('p', 'scene'); sc.appendChild(enSpan(it.s)); add(box, sc);
                add(box, el('p', 'caption', it.ar));
                const choicesBox = el('div', 'choices');
                const feedback = el('div', 'feedback'); feedback.setAttribute('aria-live', 'polite'); feedback.style.marginTop = '14px';
                const actions = el('div', 'actions');
                shuffle(it.c.map((_, i) => i)).forEach((oi) => {
                    const b = el('button', 'choice'); b.type = 'button'; b.appendChild(enSpan(it.c[oi]));
                    b.addEventListener('click', () => {
                        if (solved) return;
                        feedback.innerHTML = '';
                        if (oi === it.a) {
                            solved = true; if (firstTry) score++;
                            Array.from(choicesBox.children).forEach((c) => { c.disabled = true; });
                            b.classList.add('is-correct');
                            sc.innerHTML = ''; sc.appendChild(enSpan(it.s.replace('___', it.c[it.a])));
                            const note = el('div', 'callout note'); add(note, el('p', 'callout-title', 'صح'), el('p', null, it.why)); feedback.appendChild(note);
                            const last = index === set.length - 1;
                            const nb = btn(last ? 'شوف النتيجة' : 'الجملة اللي بعدها', 'primary', () => { if (last) finish(); else { index++; render(); } });
                            actions.innerHTML = ''; actions.appendChild(nb); setTimeout(() => nb.focus({ preventScroll: true }), 0);
                        } else {
                            firstTry = false; b.classList.add('is-wrong'); b.disabled = true;
                            const note = el('div', 'callout warning'); add(note, el('p', 'callout-title', 'مش دي'), el('p', null, 'جرب اختيار تاني.')); feedback.appendChild(note);
                        }
                    });
                    choicesBox.appendChild(b);
                });
                add(box, choicesBox, feedback, actions);
            }
            function finish() {
                markDay(); save();
                box.innerHTML = '';
                const pct = Math.round((score / set.length) * 100);
                add(box, el('p', 'group-label', 'النتيجة'), el('h2', null, 'كمّل الجملة: ' + score + ' من ' + set.length));
                const row = el('div', 'result-row');
                add(row, ring(pct, 'النتيجة ' + pct + ' بالمية'), el('p', null, 'ده عدد الجمل اللي جاوبتها صح من أول محاولة. التمرين ده للتدريب ومبيتسجلش في نتايج الاختبارات.'));
                box.appendChild(row);
                const a = el('div', 'actions'); add(a, btn('تمرين جديد', 'primary', start), link('رجوع للتدريب', '#/practice', 'btn secondary')); box.appendChild(a);
            }
            render();
        }
        start();
    }

    /* ---------- listening practice: hear a recorded clip, choose its Arabic meaning ---------- */
    function listenPool() {
        const seen = {}, out = [];
        lessons.forEach((l) => l.steps.forEach((st) => {
            [st.phrase].concat(st.them ? [{ en: st.them, ar: st.themAr }] : []).forEach((p) => {
                if (!p || !p.en || !p.ar || seen[p.en] || !AUDIO_MAP[p.en.replace(/\s+/g, ' ').trim()]) return;
                seen[p.en] = 1; out.push(p);
            });
        }));
        return out;
    }
    function listenView() {
        app.innerHTML = '';
        app.appendChild(pageHead('تمرين السمع', 'اسمع الجملة بالإنجليزي من غير ما تشوفها، واختار معناها بالعربي. اضغط على السماعة تسمعها عادي، أو بالبطيء لو عايز.'));
        const wrap = el('div', 'narrow');
        const box = el('section', 'group card-box');
        wrap.appendChild(box); app.appendChild(wrap);
        const pool = listenPool();
        function start() {
            const set = shuffle(pool).slice(0, 8);
            let index = 0, score = 0;
            function render() {
                const p = set[index];
                const others = shuffle(pool.filter((q) => q.ar !== p.ar)).slice(0, 2);
                const opts = shuffle([p].concat(others));
                let firstTry = true, solved = false;
                box.innerHTML = '';
                add(box, el('p', 'counter', 'جملة ' + (index + 1) + ' من ' + set.length));
                add(box, el('p', 'scene', 'اسمع الجملة واختار معناها:'));
                const sbar = el('div', 'speak-bar');
                const s1 = speakBtn(p.en), s2 = speakBtn(p.en, true);
                if (s1) sbar.appendChild(s1); if (s2) sbar.appendChild(s2);
                box.appendChild(sbar);
                const list = el('div', 'choices');
                const feedback = el('div', 'feedback'); feedback.setAttribute('aria-live', 'polite');
                const actions = el('div', 'actions');
                opts.forEach((o) => {
                    const b = el('button', 'choice', o.ar); b.type = 'button'; b.dir = 'rtl'; b.lang = 'ar'; b.style.textAlign = 'right'; b.addEventListener('click', () => {
                        if (solved) return;
                        if (o === p) {
                            solved = true; if (firstTry) score++;
                            b.classList.add('is-correct');
                            feedback.innerHTML = '';
                            const note = el('div', 'callout note'); add(note, el('p', 'callout-title', 'صح'));
                            feedback.appendChild(note);
                            const keep = el('div', 'keep'); add(keep, el('p', 'keep-label', 'افتكر الجملة دي'), phraseLine(p)); feedback.appendChild(keep);
                            const last = index === set.length - 1;
                            const nb = btn(last ? 'شوف النتيجة' : 'الجملة اللي بعدها', 'primary', () => { if (last) finish(); else { index++; render(); } });
                            actions.appendChild(nb); setTimeout(() => nb.focus({ preventScroll: true }), 0);
                        } else {
                            firstTry = false; b.classList.add('is-wrong');
                            feedback.innerHTML = '';
                            const note = el('div', 'callout warning'); add(note, el('p', 'callout-title', 'مش ده'), el('p', null, 'اسمع تاني وجرب اختيار تاني.'));
                            feedback.appendChild(note);
                        }
                    });
                    list.appendChild(b);
                });
                add(box, list, feedback, actions);
            }
            function finish() {
                markDay(); save();
                box.innerHTML = '';
                const pct = Math.round((score / set.length) * 100);
                add(box, el('p', 'group-label', 'النتيجة'), el('h2', null, 'تمرين السمع: ' + score + ' من ' + set.length));
                const row = el('div', 'result-row');
                add(row, ring(pct, 'النتيجة ' + pct + ' بالمية'), el('p', null, 'ده عدد الجمل اللي فهمتها من أول محاولة. التمرين ده للتدريب ومبيتسجلش في نتايج الاختبارات.'));
                box.appendChild(row);
                const a = el('div', 'actions'); add(a, btn('تمرين جديد', 'primary', start), link('رجوع للتدريب', '#/practice', 'btn secondary')); box.appendChild(a);
            }
            render();
        }
        start();
    }

    /* ---------- word-tile sentence building ---------- */
    function buildPhrases() {
        const seen = {}, out = [];
        lessons.forEach((l) => l.steps.forEach((st) => {
            const p = st.phrase;
            if (!p || !p.en || !p.ar) return;
            const w = p.en.trim().split(/\s+/);
            if (w.length < 3 || w.length > 9 || seen[p.en]) return;
            seen[p.en] = 1; out.push(p);
        }));
        return out;
    }
    function buildView() {
        app.innerHTML = '';
        app.appendChild(pageHead('رتّب الجملة', 'شوف المعنى بالعربي ورتّب الكلمات الإنجليزي بالترتيب الصح. الكلمات اللي بتضغط عليها بتنتقل فوق، واضغط عليها تاني لو عايز ترجعها.'));
        const wrap = el('div', 'narrow');
        const box = el('section', 'group card-box');
        wrap.appendChild(box); app.appendChild(wrap);
        const pool = buildPhrases();
        function start() {
            const set = shuffle(pool).slice(0, 8);
            let index = 0, score = 0;
            function scramble(words) {
                let t, n = 0;
                do { t = shuffle(words.map((_, i) => i)); n++; } while (n < 20 && t.every((v, i) => v === i));
                return t;
            }
            function render() {
                const p = set[index];
                const words = p.en.trim().split(/\s+/);
                const order = scramble(words);
                const chosen = [];
                let firstTry = true, solved = false;
                box.innerHTML = '';
                add(box, el('p', 'counter', 'جملة ' + (index + 1) + ' من ' + set.length));
                add(box, el('p', 'scene', 'رتّب الجملة اللي معناها: ' + p.ar));
                const ans = el('div', 'tile-row tile-ans'); ans.dir = 'ltr'; ans.setAttribute('aria-label', 'جملتك');
                const bank = el('div', 'tile-row tile-bank'); bank.dir = 'ltr'; bank.setAttribute('aria-label', 'الكلمات المتاحة');
                const feedback = el('div', 'feedback'); feedback.setAttribute('aria-live', 'polite');
                const actions = el('div', 'actions');
                const check = btn('تحقق', 'primary', verify);
                function draw() {
                    ans.innerHTML = ''; bank.innerHTML = '';
                    chosen.forEach((wi) => { const t = el('button', 'tile', words[wi]); t.type = 'button'; t.lang = 'en'; t.disabled = solved; t.addEventListener('click', () => { chosen.splice(chosen.indexOf(wi), 1); feedback.innerHTML = ''; draw(); }); ans.appendChild(t); });
                    order.forEach((wi) => { if (chosen.indexOf(wi) >= 0) return; const t = el('button', 'tile', words[wi]); t.type = 'button'; t.lang = 'en'; t.addEventListener('click', () => { chosen.push(wi); feedback.innerHTML = ''; draw(); }); bank.appendChild(t); });
                    ans.classList.toggle('is-empty', !chosen.length);
                    check.disabled = chosen.length !== words.length || solved;
                }
                function verify() {
                    const got = chosen.map((i) => words[i]).join(' ');
                    feedback.innerHTML = '';
                    if (got === words.join(' ')) {
                        solved = true; if (firstTry) score++;
                        draw();
                        const note = el('div', 'callout note');
                        add(note, el('p', 'callout-title', 'صح، الترتيب سليم'));
                        feedback.appendChild(note);
                        const keep = el('div', 'keep'); add(keep, el('p', 'keep-label', 'افتكر الجملة دي'), phraseLine(p)); feedback.appendChild(keep);
                        const last = index === set.length - 1;
                        actions.innerHTML = '';
                        const nb = btn(last ? 'شوف النتيجة' : 'الجملة اللي بعدها', 'primary', () => { if (last) finish(); else { index++; render(); } });
                        actions.appendChild(nb); setTimeout(() => nb.focus({ preventScroll: true }), 0);
                    } else {
                        firstTry = false;
                        const note = el('div', 'callout warning');
                        add(note, el('p', 'callout-title', 'الترتيب مش مظبوط'), el('p', null, 'جرب تغيّر ترتيب الكلمات. ولو محتار اضغط وريني الإجابة.'));
                        feedback.appendChild(note);
                        const show = btn('وريني الإجابة', 'ghost', () => { chosen.length = 0; words.forEach((_, i) => chosen.push(i)); draw(); verify(); });
                        const clear = btn('امسح وابدأ تاني', 'secondary', () => { chosen.length = 0; feedback.innerHTML = ''; draw(); });
                        const row = el('div', 'actions'); add(row, clear, show); feedback.appendChild(row);
                    }
                }
                add(actions, check);
                add(box, ans, bank, feedback, actions);
                draw();
            }
            function finish() {
                markDay(); save();
                box.innerHTML = '';
                const pct = Math.round((score / set.length) * 100);
                add(box, el('p', 'group-label', 'النتيجة'), el('h2', null, 'ترتيب الجمل: ' + score + ' من ' + set.length));
                const row = el('div', 'result-row');
                add(row, ring(pct, 'النتيجة ' + pct + ' بالمية'), el('p', null, 'ده عدد الجمل اللي رتبتها صح من أول محاولة. التمرين ده للتدريب ومبيتسجلش في نتايج الاختبارات.'));
                box.appendChild(row);
                const a = el('div', 'actions'); add(a, btn('تمرين جديد', 'primary', start), link('رجوع للتدريب', '#/practice', 'btn secondary')); box.appendChild(a);
            }
            render();
        }
        start();
    }

    /* ---------- result screen shared by tests ---------- */
    function resultView(container, title, steps, score, results, again, backHref, backText) {
        container.innerHTML = '';
        const pct = Math.round((score / steps.length) * 100);
        add(container, el('p', 'group-label', 'النتيجة'));
        add(container, el('h2', null, title + ': ' + score + ' من ' + steps.length));
        const row = el('div', 'result-row');
        add(row, ring(pct, 'النتيجة ' + pct + ' بالمية'), el('p', null, 'ده عدد الإجابات الصح من أول مرة. التصحيح بيفضل متاح، والغلطات الجاية بتتحفظ في صفحة تقدمي عشان تراجعها.'));
        container.appendChild(row);
        const wrong = steps.map((s, i) => ({ s: s, ok: results[i] })).filter((x) => !x.ok);
        if (wrong.length) {
            const box = el('div', 'callout warning');
            box.appendChild(el('p', 'callout-title', 'اللي غلطت فيه (' + wrong.length + ')'));
            const ul = el('ul', 'wrong-list');
            wrong.forEach((x) => {
                const li = el('li');
                if (x.s.them) li.appendChild(enSpan(x.s.them, 'block')); else li.appendChild(mixedEl('span', null, x.s.scene));
                const ans = el('span', 'meaning'); ans.appendChild(document.createTextNode('الإجابة الصح: ')); ans.appendChild(enSpan(x.s.choices[x.s.correct]));
                li.appendChild(ans);
                ul.appendChild(li);
            });
            box.appendChild(ul);
            container.appendChild(box);
        } else container.appendChild(el('div', 'callout note', 'كل إجاباتك صح من أول مرة.'));
        const actions = el('div', 'actions');
        add(actions, btn('إعادة الاختبار', 'primary', again), link(backText, backHref, 'btn secondary'));
        container.appendChild(actions);
    }

    /* ---------- views ---------- */
    function nextLesson() { return lessons.find((l) => !P.lessons[l.id]) || null; }

    function lessonCard(l) {
        const s = P.lessons[l.id];
        const a = link('', '#/lesson-' + l.number, 'card');
        a.appendChild(el('span', 'card-num', String(l.number)));
        const body = el('span', 'card-body');
        add(body, el('span', 'card-title', l.title), el('span', 'card-sub', l.subtitle));
        if (s) body.appendChild(bar((s.score / l.steps.length) * 100));
        a.appendChild(body);
        a.appendChild(el('span', 'card-state' + (s ? ' is-done' : ''), s ? s.score + '/' + l.steps.length + ' ✓' : 'لم يبدأ'));
        return a;
    }

    function home() {
        const st = stats();
        app.innerHTML = '';
        const name = P.profile.name;
        app.appendChild(pageHead(name ? 'أهلاً يا ' + name : site.title, site.intro));

        const main = el('div', 'main-col');
        const next = nextLesson();
        const cont = el('div', 'continue');
        add(cont, el('p', 'group-label', next ? (st.answered ? 'كمّل من حيث وقفت' : 'ابدأ من هنا') : 'خلصت كل الدروس'),
            el('h2', null, next ? 'الدرس ' + next.number + ': ' + next.title : 'ممتاز، راجع نفسك في الاختبارات'),
            el('p', null, next ? next.subtitle : 'جرب الاختبار الشامل أو راجع أخطاءك في التدريب.'));
        const ca = el('div', 'actions');
        ca.appendChild(next ? link(st.answered ? 'كمّل الدرس' : 'ابدأ الدرس', '#/lesson-' + next.number, 'btn primary') : link('الاختبار الشامل', '#/test-mixed', 'btn primary'));
        ca.appendChild(link('تدريب سريع', '#/practice', 'btn secondary'));
        cont.appendChild(ca);
        main.appendChild(cont);
        const statsRow = el('div', 'stats');
        add(statsRow, stat(st.done + '/' + lessons.length, 'دروس خلصتها'), stat(st.acc === null ? '-' : st.acc + '%', 'دقة الإجابات من أول مرة'), stat(st.fixed, 'أخطاء اتصححت'), stat(st.miss.length, 'أسئلة للمراجعة'));
        if (st.answered) main.appendChild(statsRow);


        const list = section(arNum(lessons.length) + ' مواقف من الحياة اليومية', 'الدروس');
        const cards = el('div', 'cards');
        lessons.forEach((l) => cards.appendChild(lessonCard(l)));
        list.appendChild(cards);
        main.appendChild(list);

        const side = el('div', 'side-col');
        const demo = panel('جرب على طول');
        const demoFlow = el('div');
        demo.appendChild(demoFlow);
        stepFlow(demoFlow, [ITEMS[0]], Object.assign({}, flowLabels, { finish: 'تمام، ابدأ الدروس' }), { onAnswer: recordAnswer, onFinish: () => { location.hash = '#/lesson-1'; } });
        side.appendChild(demo);
        const how = panel('الطريقة');
        const ol = el('ol', 'method');
        site.method.forEach((m) => ol.appendChild(el('li', null, m)));
        how.appendChild(ol);
        side.appendChild(how);
        app.appendChild(cols(main, side));
    }

    function lessonsView() {
        app.innerHTML = '';
        app.appendChild(pageHead('الدروس', arNum(lessons.length) + ' مواقف من الحياة اليومية. كل درس ٤ خطوات، وتقدر تعيده في أي وقت.'));
        const cards = el('div', 'cards wide');
        lessons.forEach((l) => cards.appendChild(lessonCard(l)));
        app.appendChild(cards);
    }

    function lessonView(num) {
        const lesson = lessons.find((l) => l.number === num);
        if (!lesson) return home();
        const stored = P.lessons[lesson.id];
        app.innerHTML = '';
        app.appendChild(pageHead(lesson.title, 'الدرس ' + lesson.number + ' من ' + lessons.length + ': ' + lesson.subtitle));
        const main = el('div', 'main-col');
        main.appendChild(el('p', 'lead', lesson.intro));
        if (stored) main.appendChild(el('p', 'caption', 'خلصت الدرس ده قبل كده: ' + stored.score + ' من ' + lesson.steps.length + ' صح من أول مرة. تقدر تعيده في أي وقت.'));
        const flowBox = el('section', 'group card-box');
        main.appendChild(flowBox);

        const side = el('div', 'side-col');
        const prog = panel('تقدمك في الدرس');
        const dots = el('div', 'dots');
        const dotEls = lesson.steps.map(() => { const d = el('span', 'dot'); dots.appendChild(d); return d; });
        const dotLabel = el('p', 'caption', '');
        add(prog, dots, dotLabel);
        const keys = el('div', 'panel');
        keys.appendChild(el('h3', null, 'جمل الدرس'));
        const pl = el('div', 'phrases');
        lesson.phrases.forEach((p) => pl.appendChild(phraseLine(p)));
        keys.appendChild(pl);
        keys.appendChild(el('p', 'caption', 'النطق بالحروف العربية تقريبي ومش بديل عن سماع النطق الصحيح.'));
        add(side, prog, keys);

        stepFlow(flowBox, lessonSteps(lesson), flowLabels, {
            onStep: (i, n) => { dotEls.forEach((d, j) => { d.className = 'dot' + (j < i ? ' is-done' : j === i ? ' is-now' : ''); }); dotLabel.textContent = 'خطوة ' + (i + 1) + ' من ' + n; },
            onAnswer: recordAnswer,
            onFinish: (score) => {
                const prev = P.lessons[lesson.id];
                P.lessons[lesson.id] = { done: true, score: score, best: Math.max(score, prev ? prev.best : 0) };
                markDay(); save();
                flowBox.innerHTML = '';
                add(flowBox, el('p', 'group-label', 'النتيجة'), el('h2', null, 'خلصت «' + lesson.title + '»'), el('p', null, 'نتيجتك: ' + score + ' من ' + lesson.steps.length + ' صح من أول مرة.'));
                const note = el('div', 'callout note');
                add(note, el('p', 'callout-title', 'ثبت المعلومة'), el('p', null, 'جمل الدرس في القاموس، وتقدر تختبر نفسك في اختبار الدرس أو في التدريب. إعادة الدرس متاحة في أي وقت.'));
                flowBox.appendChild(note);
                const actions = el('div', 'actions');
                const nx = lessons.find((l) => l.number === lesson.number + 1);
                if (nx) actions.appendChild(link('الدرس اللي بعده: ' + nx.title, '#/lesson-' + nx.number, 'btn primary'));
                add(actions, link('اختبار الدرس', '#/test-lesson-' + lesson.number, 'btn secondary'), link('رجوع للدروس', '#/lessons', 'btn secondary'));
                flowBox.appendChild(actions);
            },
        });
        app.appendChild(cols(main, side));
    }

    function runSet(title, steps, kind, backHref, backText, saveFn) {
        const box = el('section', 'group card-box');
        function start() {
            const set = steps();
            stepFlow(box, set, Object.assign({}, flowLabels, { finish: 'شوف النتيجة', next: 'السؤال اللي بعده' }), {
                showTag: true,
                onAnswer: recordAnswer,
                onFinish: (score, results) => { if (saveFn) saveFn(score); markDay(); save(); resultView(box, title, set, score, results, start, backHref, backText); },
            });
        }
        start();
        return box;
    }

    function practiceView() {
        app.innerHTML = '';
        app.appendChild(pageHead('تدريب واختبارات', 'تدريب بتصحيح فوري ومن غير درجة، واختبارات بنتيجة تتحفظ. الاتنين في مكان واحد.'));
        const st = stats();
        const main = el('div', 'main-col');
        const side = el('div', 'side-col');
        const holder = el('div');
        main.appendChild(holder);
        const picker = el('section', 'group card-box');
        picker.appendChild(el('h2', null, 'اختار نوع التدريب'));
        const actions = el('div', 'actions');
        const mix = btn('١٠ أسئلة متنوعة', 'primary', () => {
            holder.innerHTML = ''; holder.appendChild(runSet('تدريب متنوع', () => shuffle(ITEMS).slice(0, 10), 'practice', '#/practice', 'رجوع للتدريب'));
        });
        const mis = btn('راجع أخطائي (' + st.miss.length + ')', 'secondary', () => {
            holder.innerHTML = '';
            const cur = stats().miss;
            if (!cur.length) { holder.appendChild(el('div', 'callout note', 'مفيش أخطاء متسجلة دلوقتي. جرب تدريب متنوع.')); return; }
            holder.appendChild(runSet('مراجعة الأخطاء', () => shuffle(cur.map((k) => byKey[k])), 'mistakes', '#/practice', 'رجوع للتدريب'));
        });
        const mst = btn('أخطاء شائعة', 'secondary', () => { location.hash = '#/mistakes'; });
        const bld = btn('رتّب الجملة', 'secondary', () => { location.hash = '#/build'; });
        const fil = btn('كمّل الجملة', 'secondary', () => { location.hash = '#/fill'; });
        const lis = btn('تمرين السمع', 'secondary', () => { location.hash = '#/listen'; });
        add(actions, mix, mis, lis, bld, fil, mst);
        picker.appendChild(actions);
        picker.appendChild(el('p', 'caption', 'الأسئلة اللي بتغلط فيها من أول مرة بتتسجل هنا، وبتتشال من القائمة لما تجاوبها صح مرتين ورا بعض.'));
        main.insertBefore(picker, holder);
        const info = panel('مفيد تعرف');
        info.appendChild(el('p', null, 'التدريب بيشمل ' + arNum(ITEMS.filter((i) => i.lesson > 0).length) + ' خطوة من الدروس و' + arNum(quiz.length) + ' أسئلة من المراجعة. مفيش وقت محدد ولا ضغط.'));
        side.appendChild(info);
        app.appendChild(cols(main, side));
        const ts = section('اختبر نفسك من ذاكرتك', 'الاختبارات');
        ts.id = 'tests-sec';
        ts.style.marginTop = '32px';
        ts.appendChild(testsGrid());
        app.appendChild(ts);
    }

    function testsGrid() {
        const grid = el('div', 'cards wide');
        function tcard(title, sub, href, state) {
            const a = link('', href, 'card');
            const body = el('span', 'card-body');
            add(body, el('span', 'card-title', title), el('span', 'card-sub', sub));
            add(a, body, el('span', 'card-state' + (state ? ' is-done' : ''), state || 'لم يبدأ'));
            return a;
        }
        grid.appendChild(tcard('المراجعة العامة', quiz.length + ' أسئلة من كل المواقف', '#/review', P.quiz ? 'الأفضل ' + P.quiz.best + '/' + quiz.length : ''));
        grid.appendChild(tcard('أخطاء شائعة', '١٠ أغلاط بتتكرر مع الناطقين بالعربي', '#/mistakes', ''));
        grid.appendChild(tcard('تمرين السمع', 'اسمع الجملة واختار معناها بالعربي', '#/listen', ''));
        grid.appendChild(tcard('رتّب الجملة', 'رتّب كلمات الجملة الإنجليزي من المعنى', '#/build', ''));
        grid.appendChild(tcard('كمّل الجملة', 'اختار الكلمة الناقصة في الجملة', '#/fill', ''));
        grid.appendChild(tcard('الاختبار الشامل', MIXED_N + ' سؤال عشوائي من كل الدروس', '#/test-mixed', P.tests.mixed ? 'الأفضل ' + P.tests.mixed.best + '/' + MIXED_N : ''));
        lessons.forEach((l) => { const t = P.tests['lesson-' + l.number]; grid.appendChild(tcard('اختبار الدرس ' + l.number + ': ' + l.title, l.steps.length + ' أسئلة بترتيب عشوائي', '#/test-lesson-' + l.number, t ? 'الأفضل ' + t.best + '/' + l.steps.length : '')); });
        return grid;
    }

    function testView(title, backTitle, get, n, saveFn) {
        app.innerHTML = '';
        app.appendChild(pageHead(title, 'جاوب من ذاكرتك. كل سؤال بيتصحح فورًا، وفي الآخر بتشوف النتيجة والغلطات.'));
        const wrap = el('div', 'narrow');
        wrap.appendChild(runSet(title, get, 'test', '#/tests', backTitle, saveFn));
        app.appendChild(wrap);
    }

    function reviewView() {
        app.innerHTML = '';
        app.appendChild(pageHead('المراجعة', 'أسئلة من كل المواقف اللي درستها. جاوب من ذاكرتك، والتصحيح هيفكرك بالسبب.'));
        const wrap = el('div', 'narrow');
        if (P.quiz) wrap.appendChild(el('p', 'caption', 'آخر نتيجة ليك: ' + P.quiz.score + ' من ' + quiz.length + '. الأفضل: ' + P.quiz.best + '.'));
        wrap.appendChild(runSet('نتيجة المراجعة', () => ITEMS.filter((i) => i.lesson === 0), 'test', '#/tests', 'رجوع للاختبارات', (score) => { P.quiz = { score: score, best: Math.max(score, P.quiz ? P.quiz.best : 0) }; }));
        app.appendChild(wrap);
    }

    function phrasesView() {
        app.innerHTML = '';
        app.appendChild(pageHead('قاموس المواقف', 'أهم الجمل من كل درس، ومعناها. اقراها بصوت عالي. النطق بالحروف العربية تقريبي ومش بديل عن سماع النطق الصحيح.'));
        const tools = el('div', 'tools');
        const input = el('input', 'search'); input.type = 'search'; input.placeholder = 'دوّر على جملة أو معنى'; input.setAttribute('aria-label', 'بحث في القاموس');
        const chips = el('div', 'chips');
        let filter = 0;
        const chipEls = [];
        function chip(text, v) { const c = btn(text, 'chip', () => { filter = v; chipEls.forEach((x) => x.el.setAttribute('aria-pressed', String(x.v === v))); draw(); }); c.setAttribute('aria-pressed', String(v === 0)); chipEls.push({ el: c, v: v }); chips.appendChild(c); }
        chip('كل الدروس', 0);
        lessons.forEach((l) => chip(l.number + '. ' + l.title, l.number));
        add(tools, input, chips);
        app.appendChild(tools);
        const out = el('div', 'phrase-grid');
        app.appendChild(out);
        const empty = el('p', 'caption', 'مفيش نتايج. جرب كلمة تانية.'); empty.hidden = true; app.appendChild(empty);
        function draw() {
            out.innerHTML = '';
            const q = input.value.trim().toLowerCase();
            let n = 0;
            lessons.forEach((l) => {
                if (filter && filter !== l.number) return;
                const items = l.phrases.filter((p) => !q || [p.en, p.ar, p.pr].join(' ').toLowerCase().indexOf(q) >= 0);
                if (!items.length) return;
                const g = el('section', 'card-box');
                g.appendChild(el('p', 'group-label', 'الدرس ' + l.number + ': ' + l.title));
                items.forEach((p) => { g.appendChild(phraseLine(p)); n++; });
                out.appendChild(g);
            });
            empty.hidden = n > 0;
        }
        input.addEventListener('input', draw);
        draw();
    }

    function progressView() {
        const st = stats();
        const guest = !!window.LangCloud && window.LangCloud.state() !== 'in';
        app.innerHTML = '';
        app.appendChild(pageHead('حسابي وتقدمي', guest ? 'إنت بتتعلم كضيف: تقدمك الحالي مش بيتحفظ. سجّل دخولك بإيميل عشان يتحفظ ويتزامن بين أجهزتك.' : 'ملخص اللي عملته، واسمك، ونسخة احتياطية من تقدمك. كله محفوظ على المتصفح ده.'));
        const main = el('div', 'main-col');
        if (guest) { const sp = window.LangCloud.panel(el, add, btn, window.__lang); sp.id = 'signin-panel'; main.appendChild(sp); }
        const row = el('div', 'stats');
        add(row, stat(st.done + '/' + lessons.length, 'دروس خلصتها'), stat(st.acc === null ? '-' : st.acc + '%', 'دقة من أول مرة'), stat(st.right, 'إجابات صح من أول مرة'), stat(st.fixed, 'أخطاء اتصححت'));
        main.appendChild(row);
        const g = section('لكل درس', 'الدروس والاختبارات');
        lessons.forEach((l) => {
            const s = P.lessons[l.id], t = P.tests['lesson-' + l.number];
            const r = el('div', 'prow');
            const head = el('div', 'prow-head');
            add(head, link(l.number + '. ' + l.title, '#/lesson-' + l.number), el('span', 'meaning', (s ? 'الدرس ' + s.score + '/' + l.steps.length : 'لم يبدأ') + (t ? ' · الاختبار ' + t.best + '/' + l.steps.length : '')));
            add(r, head, bar(s ? (s.score / l.steps.length) * 100 : 0));
            g.appendChild(r);
        });
        const rv = el('div', 'prow');
        add(rv, el('div', 'prow-head', ''), bar(P.quiz ? (P.quiz.best / quiz.length) * 100 : 0));
        rv.firstChild.appendChild(link('المراجعة العامة', '#/review'));
        rv.firstChild.appendChild(el('span', 'meaning', P.quiz ? 'الأفضل ' + P.quiz.best + '/' + quiz.length : 'لم يبدأ'));
        g.appendChild(rv);
        main.appendChild(g);

        const side = el('div', 'side-col');
        const mp = panel('أسئلة للمراجعة');
        if (st.miss.length) {
            mp.appendChild(el('p', null, 'عندك ' + st.miss.length + ' سؤال غلطت فيهم من أول مرة.'));
            mp.appendChild(link('راجعهم في التدريب', '#/practice', 'btn primary'));
        } else mp.appendChild(el('p', null, 'مفيش أسئلة متسجلة للمراجعة.'));
        side.appendChild(mp);
        const dp = panel('أيام المذاكرة');
        const days = el('div', 'days');
        for (let i = 13; i >= 0; i--) {
            const d = new Date(); d.setDate(d.getDate() - i);
            const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
            const c = el('span', 'day' + (P.days.indexOf(k) >= 0 ? ' on' : '')); c.title = k; c.setAttribute('aria-label', k + (P.days.indexOf(k) >= 0 ? ': ذاكرت' : ': لم تذاكر'));
            days.appendChild(c);
        }
        add(dp, days, el('p', 'caption', 'ده سجل أيام ذاكرت فيها (' + st.days + ' يوم). مفيش عدّاد بيتصفّر، وتقدر ترجع في أي وقت.'));
        side.appendChild(dp);
        app.appendChild(cols(main, side));
        const ph = section('حفظ على هذا المتصفح، ومزامنة مع حسابك', 'الملف الشخصي والنسخة الاحتياطية');
        ph.id = 'profile-sec';
        ph.style.marginTop = '32px';
        ph.appendChild(profileBlock());
        app.appendChild(ph);
    }

    function profileBlock() {
        const main = el('div', 'main-col');
        const g = el('section', 'group card-box');
        const av = el('div', 'avatar', (P.profile.name || '؟').trim().charAt(0) || '؟');
        const nameLab = el('label', 'field-label', 'الاسم اللي يظهر لك'); nameLab.htmlFor = 'pname';
        const name = el('input', 'search'); name.id = 'pname'; name.maxLength = 30; name.value = P.profile.name; name.placeholder = 'اكتب اسمك الأول';
        const msg = el('p', 'caption', ''); msg.setAttribute('aria-live', 'polite');
        const saveB = btn('حفظ الاسم', 'primary', () => { P.profile.name = name.value.trim().slice(0, 30); save(); av.textContent = (P.profile.name || '؟').charAt(0); msg.textContent = guest ? 'الاسم مش هيتحفظ غير لما تسجّل دخولك.' : 'اتحفظ على المتصفح ده.'; });
        add(g, av, nameLab, name, saveB, msg);
        main.appendChild(g);

        if (window.LangCloud && !guest) main.appendChild(window.LangCloud.panel(el, add, btn, window.__lang));
        const ex = el('section', 'group card-box');
        add(ex, el('h2', null, 'انقل تقدمك لجهاز تاني'));
        ex.appendChild(el('p', null, guest ? 'تقدمك في الجلسة دي مش محفوظ، وهيضيع لو قفلت الصفحة. نزّل نسخة احتياطية كملف لو عايز تحتفظ بيه، أو سجّل دخولك عشان يتحفظ.' : 'تقدّمك محفوظ داخل ذاكرة هذا المتصفح فقط، وقد يُحذف لو مسحت بيانات التصفح. نزّل نسخة احتياطية كملف، واستوردها لاستعادتها على نفس الجهاز أو على جهاز تاني.'));
        const act = el('div', 'actions');
        const exMsg = el('p', 'caption', ''); exMsg.setAttribute('aria-live', 'polite');
        const dl = btn('نزّل ملف التقدم', 'secondary', () => {
            const blob = new Blob([JSON.stringify(P, null, 2)], { type: 'application/json' });
            const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'english-by-situations-progress.json';
            document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            exMsg.textContent = 'الملف نزل. احتفظ بيه في مكان آمن.';
        });
        const file = el('input'); file.type = 'file'; file.accept = 'application/json,.json'; file.hidden = true; file.id = 'pfile';
        const up = btn('استيراد ملف تقدم', 'secondary', () => file.click());
        file.addEventListener('change', () => {
            const f = file.files && file.files[0];
            if (!f) return;
            if (f.size > 200000) { exMsg.textContent = 'الملف كبير ومش ملف تقدم من الموقع.'; return; }
            const rd = new FileReader();
            rd.onload = () => {
                try {
                    const obj = JSON.parse(String(rd.result));
                    if (!obj || typeof obj !== 'object' || (!obj.lessons && !obj.answers)) throw new Error('shape');
                    P = normalize(obj); save();
                    exMsg.textContent = 'اتستورد التقدم بنجاح. بيستبدل التقدم الحالي.';
                    name.value = P.profile.name; av.textContent = (P.profile.name || '؟').charAt(0);
                } catch (e) { exMsg.textContent = 'الملف مش صالح، ماحصلش أي تغيير.'; }
            };
            rd.readAsText(f);
            file.value = '';
        });
        add(act, dl, up, file);
        add(ex, act, exMsg);
        main.appendChild(ex);

        const side = el('div', 'side-col');
        const rs = panel('مسح التقدم');
        rs.appendChild(el('p', null, 'بيمسح اسمك وتقدمك وأخطاءك من المتصفح ده بس. لو داخل بحساب، البيانات على السيرفر بتفضل ولسه ممكن تنزل تاني بالمزامنة. للحذف النهائي من السيرفر استعمل زرار حذف الحساب.'));
        let armed = false;
        const rb = btn('امسح كل حاجة', 'secondary', () => {
            if (!armed) { armed = true; rb.textContent = 'اضغط تاني للتأكيد'; rb.classList.add('danger'); return; }
            try { localStorage.removeItem(OLD_KEY); localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
            P = normalize({}); save(); route();
        });
        rs.appendChild(rb);
        side.appendChild(rs);
        const tp = panel('جولة تعريفية');
        tp.appendChild(el('p', null, 'عايز تشوف الشرح السريع للموقع تاني؟'));
        tp.appendChild(btn('افتح الجولة', 'secondary', () => showTour()));
        side.appendChild(tp);
        const about = panel('عن بياناتك');
        about.appendChild(el('p', null, 'الموقع مجاني والدخول بحساب. اسمك ونتايجك وأيام مذاكرتك بتتحفظ في متصفحك، وبتتخزن كمان على سيرفرات جوجل (Firebase) مع إيميلك لو الإيميل متأكد. التفاصيل في صفحة الخصوصية. مسح التقدم من هنا بيمسح اللي على المتصفح بس، وحذف الحساب بيمسح اللي على السيرفر.'));
        about.appendChild(el('p', 'caption', 'زراير الاستماع بتشغّل تسجيلات إنجليزي بصوت رجل (صوت مُولَّد بالحاسوب، مش ناطق أصلي، فاعتبره مرجع تقريبي). التسجيلات جزء من الموقع وبتتحمل منه. لو جملة مالهاش تسجيل، المتصفح ممكن يستخدم صوت جهازك، وده ممكن يعتمد على جهازك أو مزود الصوت بتاعه.'));
        side.appendChild(about);
        return cols(main, side);
    }

    /* ---------- router ---------- */
    const navLinks = Array.from(document.querySelectorAll('[data-nav]'));
    (function shortNav() {
        const short = { practice: 'تدريب', progress: 'حسابي' };
        const mq = window.matchMedia ? window.matchMedia('(max-width: 620px)') : null;
        function apply() {
            navLinks.forEach((a) => {
                if (!a.dataset.full) a.dataset.full = a.textContent;
                const s = mq && mq.matches && short[a.dataset.nav];
                a.textContent = s || a.dataset.full;
                if (s) a.setAttribute('aria-label', a.dataset.full); else a.removeAttribute('aria-label');
            });
        }
        apply();
        if (mq) { if (mq.addEventListener) mq.addEventListener('change', apply); else if (mq.addListener) mq.addListener(apply); }
    })();
    /* ---------- first-entry quick tour: consecutive screenshots with Next ---------- */
    const TOUR = [
        { img: 'tour/1.jpg', t: 'أهلاً بيك!', d: 'الموقع بيعلّمك إنجليزي من مواقف حقيقية. هتشوف دلوقتي في ٦ صور سريعة إنت هتعمل إيه وفين. الشريط اللي فوق فيه كل الأقسام.' },
        { img: 'tour/2.jpg', t: 'الدروس: ٥٢٧ موقف', d: 'من قسم «الدروس» اختار موقف (مطار، فندق، مطعم...) وابدأ بالترتيب. كل درس بيتحسب ومحفوظ ليك.' },
        { img: 'tour/3.jpg', t: 'جوه الدرس', d: 'بتقرأ الموقف وتسمع الشخص اللي قدامك، وبعدين تختار ردك من ٣ اختيارات. التصحيح بيظهر فورًا مع السبب بالعربي.' },
        { img: 'tour/4.jpg', t: 'التدريب والاختبارات', d: 'من «تدريب واختبارات» جرّب أسئلة متنوعة، تمرين السمع، ترتيب الجملة، وراجع أخطاءك. وفيه اختبار لكل درس.' },
        { img: 'tour/5.jpg', t: 'القاموس', d: 'في «القاموس» كل الجمل الأساسية في مكان واحد، تقدر تسمع نطقها بالعادي أو بالبطيء.' },
        { img: 'tour/6.jpg', t: 'حسابي وتقدمي', d: 'هنا بتشوف نتيجتك وأيام مذاكرتك، وتقدر تغيّر اسمك أو تحذف حسابك وبياناتك. تقدر تفتح الجولة دي تاني من نفس الصفحة.' },
    ];
    function tourKey() { const u = window.LangCloud && window.LangCloud.uid && window.LangCloud.uid(); return u ? 'lang-tour-v1-' + u : null; }
    function tourSeen() { const k = tourKey(); if (!k) return true; if (!(window.LangCloud.isNewSignup && window.LangCloud.isNewSignup())) return true; try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } }
    function tourMark() { const k = tourKey(); if (k) { try { localStorage.setItem(k, '1'); } catch (e) { /* ignore */ } } }
    function showTour() {
        if (document.getElementById('tour')) return;
        const prevFocus = document.activeElement;
        let i = 0;
        const ov = el('div', 'tour'); ov.id = 'tour'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'جولة سريعة في الموقع');
        const card = el('div', 'tour-card');
        ov.appendChild(card);
        function close() { tourMark(); ov.remove(); document.body.classList.remove('tour-open'); if (prevFocus && prevFocus.focus) { try { prevFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }
        function draw() {
            const s = TOUR[i], last = i === TOUR.length - 1;
            card.innerHTML = '';
            const top = el('div', 'tour-top');
            add(top, el('span', 'tour-count', (i + 1) + ' من ' + TOUR.length));
            if (!last) add(top, btn('تخطي', 'ghost', close));
            const fig = el('div', 'tour-fig');
            const im = el('img'); im.src = s.img; im.alt = 'صورة من الموقع: ' + s.t; im.width = 390; im.height = 700; im.decoding = 'async';
            fig.appendChild(im);
            const h = el('h2', 'tour-title', s.t); h.tabIndex = -1;
            const dots = el('div', 'tour-dots'); dots.setAttribute('aria-hidden', 'true');
            TOUR.forEach((_, k) => dots.appendChild(el('span', k === i ? 'on' : '')));
            const row = el('div', 'actions tour-actions');
            if (i > 0) add(row, btn('السابق', 'secondary', () => { i--; draw(); }));
            const nx = btn(last ? 'ابدأ الدروس' : 'التالي', 'primary', () => { if (last) { close(); } else { i++; draw(); } });
            add(row, nx);
            add(card, top, fig, h, el('p', 'tour-text', s.d), dots, row);
            setTimeout(() => nx.focus({ preventScroll: true }), 0);
        }
        ov.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') { close(); return; }
            if (e.key === 'Tab') {
                const f = Array.from(ov.querySelectorAll('button')).filter((b) => !b.disabled);
                if (!f.length) return;
                const a = f.indexOf(document.activeElement);
                if (e.shiftKey && a <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
                else if (!e.shiftKey && a === f.length - 1) { e.preventDefault(); f[0].focus(); }
            }
        });
        document.body.classList.add('tour-open');
        document.body.appendChild(ov);
        draw();
    }
    window.__showTour = showTour;

    function gateView() {
        document.body.classList.add('is-gated');
        app.innerHTML = '';
        const st = window.LangCloud.state();
        app.appendChild(pageHead('أهلاً بيك في اتعلم إنجليزي بالمواقف', st === 'out' ? 'سجّل دخولك أو اعمل حساب جديد عشان تبدأ.' : ''));
        const wrap = el('div', 'narrow gate-card');
        if (st === 'out') {
            wrap.appendChild(window.LangCloud.panel(el, add, btn, window.__lang, { title: 'تسجيل الدخول', brief: true }));
        } else if (st === 'error') {
            const box = el('section', 'group card-box');
            add(box, el('p', null, 'مقدرناش نتأكد من حسابك. اتأكد إن النت شغال وجرب تاني.'), btn('جرب تاني', 'primary', () => window.LangCloud.retry()));
            wrap.appendChild(box);
        } else {
            const box = el('section', 'group card-box'); box.setAttribute('role', 'status');
            add(box, el('p', null, 'ثانية واحدة، بنتأكد من حسابك...'));
            wrap.appendChild(box);
        }
        if (st === 'out') {
            const pts = el('ul', 'gate-points');
            ['مواقف حقيقية من الحياة اليومية', 'تصحيح فوري بالعربي مع السبب', 'مجاني ومن غير إعلانات'].forEach(t => pts.appendChild(el('li', null, t)));
            wrap.appendChild(pts);
        }
        app.appendChild(wrap);
        const t = document.getElementById('page-title'); if (t) t.focus({ preventScroll: true });
    }
    function route() {
        Speech.stop();
        document.body.classList.remove('is-gated');
        if (!tourSeen()) setTimeout(showTour, 0);
        const hash = location.hash.replace(/^#\/?/, '');
        let section = 'home';
        if (hash.startsWith('lesson-')) { section = 'lessons'; lessonView(parseInt(hash.slice(7), 10)); }
        else if (hash === 'lessons') { section = 'lessons'; lessonsView(); }
        else if (hash === 'practice') { section = 'practice'; practiceView(); }
        else if (hash === 'tests') { section = 'practice'; practiceView(); const t = document.getElementById('tests-sec'); if (t) t.scrollIntoView(); return finishRoute(section, true); }
        else if (hash === 'mistakes') { section = 'practice'; mistakesView(); }
        else if (hash === 'build') { section = 'practice'; buildView(); }
        else if (hash === 'listen') { section = 'practice'; listenView(); }
        else if (hash === 'fill') { section = 'practice'; fillView(); }
        else if (hash === 'review') { section = 'practice'; reviewView(); }
        else if (hash === 'test-mixed') { section = 'practice'; testView('الاختبار الشامل', 'رجوع للاختبارات', () => shuffle(ITEMS).slice(0, MIXED_N), MIXED_N, (s) => { const p = P.tests.mixed; P.tests.mixed = { last: s, best: Math.max(s, p ? p.best : 0) }; }); }
        else if (hash.startsWith('test-lesson-')) {
            const l = lessons.find((x) => x.number === parseInt(hash.slice(12), 10));
            if (l) { section = 'practice'; testView('اختبار الدرس ' + l.number + ': ' + l.title, 'رجوع للاختبارات', () => shuffle(lessonSteps(l)), l.steps.length, (s) => { const k = 'lesson-' + l.number; const p = P.tests[k]; P.tests[k] = { last: s, best: Math.max(s, p ? p.best : 0) }; }); } else home();
        }
        else if (hash === 'phrases') { section = 'phrases'; phrasesView(); }
        else if (hash === 'progress') { section = 'progress'; progressView(); }
        else if (hash === 'profile') { section = 'progress'; progressView(); const t = document.getElementById('profile-sec'); if (t) t.scrollIntoView(); return finishRoute(section, true); }
        else home();
        finishRoute(section);
    }
    function finishRoute(section, keepScroll) {
        const gst = window.LangCloud && window.LangCloud.state();
        if ((gst === 'out' || gst === 'error') && section !== 'progress' && !document.getElementById('guest-note')) {
            const gn = el('section', 'group card-box'); gn.id = 'guest-note';
            add(gn, el('p', null, 'إنت بتتعلم كضيف: كل الدروس والتدريبات شغالة، بس تقدمك مش بيتحفظ. لو عايز تقدمك يتحفظ، سجّل دخولك بإيميل.'), btn('سجّل عشان تحفظ تقدمك', 'primary', () => { location.hash = '#/progress'; }));
            app.insertBefore(gn, app.firstChild);
        }
        navLinks.forEach((a) => { if (a.dataset.nav === section) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
        document.body.classList.toggle('is-home', section === 'home');
        if (!keepScroll) window.scrollTo(0, 0);
        const t = document.getElementById('page-title');
        if (t) t.focus({ preventScroll: true });
    }
    window.addEventListener('hashchange', route);
    window.__lang = { tour: () => { if (!tourSeen()) showTour(); }, get: () => P, set: (p) => { P = normalize(p); Store.write(P); }, normalize: normalize, refresh: () => { if (/^#\/(progress|profile)/.test(location.hash)) route(); } };
    if (window.LangCloud) { window.LangCloud.onAuth(() => route()); window.LangCloud.init(window.__lang); }
    route();
})();
