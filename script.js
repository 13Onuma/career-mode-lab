document.addEventListener("DOMContentLoaded", () => {
    // ========================================
    // SUPABASE 接続設定
    // ========================================

    const SUPABASE_URL = "https://rqdgbxphepbhhtymnvvm.supabase.co";

    const SUPABASE_ANON_KEY = "sb_publishable_2siLtC5Z6YjExT7IQaEhlw_uTiwqcoY";

    const supabaseClient = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
    );

    // ========================================
    // クラウド同期設定
    // ========================================

    let cloudSyncReady = false;
    let cloudSaveTimer = null;

    function scheduleCloudSave() {
        if (!cloudSyncReady) return;

        clearTimeout(cloudSaveTimer);

        cloudSaveTimer = setTimeout(() => {
            saveCareerDataToCloud();
        }, 1500);
    }

    // ========================================
    // クラウドへのデータ保存
    // ========================================


    async function saveCareerDataToCloud() {
        try {
            const { data: sessionData, error: sessionError } =
                await supabaseClient.auth.getSession();

            if (sessionError) throw sessionError;

            const user = sessionData.session?.user;

            if (!user || !careerData) return false;

            const { error } = await supabaseClient
                .from("career_mode_data")
                .upsert({
                    user_id: user.id,
                    data: {
                        careers: careerData
                    },
                    updated_at: new Date().toISOString()
                }, {
                    onConflict: "user_id"
                });

            if (error) throw error;

            console.log("クラウド保存成功");
            return true;

        } catch (error) {
            console.error("クラウド保存エラー:", error);
            return false;
        }
    }




    // ========================================
    // SUPABASE 認証機能
    // ========================================

    const authScreen = document.getElementById("auth-screen");
    const authForm = document.getElementById("auth-form");
    const authEmail = document.getElementById("auth-email");
    const authPassword = document.getElementById("auth-password");
    const authSubmit = document.getElementById("auth-submit");
    const authMessage = document.getElementById("auth-message");
    const loginTab = document.getElementById("login-tab");
    const signupTab = document.getElementById("signup-tab");

    let authMode = "login";

    // ログイン・新規登録の切り替え
    function setAuthMode(mode) {
        authMode = mode;

        loginTab.classList.toggle("active", mode === "login");
        signupTab.classList.toggle("active", mode === "signup");

        authSubmit.textContent =
            mode === "login" ? "ログイン" : "アカウントを作成";

        authMessage.textContent = "";
    }

    loginTab.addEventListener("click", () => {
        setAuthMode("login");
    });

    signupTab.addEventListener("click", () => {
        setAuthMode("signup");
    });

    // ログイン・新規登録の実行
    authForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const email = authEmail.value.trim();
        const password = authPassword.value;

        authSubmit.disabled = true;
        authMessage.textContent = "認証中...";

        try {
            let result;

            if (authMode === "login") {
                result = await supabaseClient.auth.signInWithPassword({
                    email,
                    password
                });
            } else {
                result = await supabaseClient.auth.signUp({
                    email,
                    password
                });
            }

            if (result.error) {
                throw result.error;
            }

            if (authMode === "signup" && !result.data.session) {
                authMessage.textContent =
                    "登録しました！メールを確認して認証を完了してください。";
            } else {
                authMessage.textContent = "認証に成功しました！";
                authMessage.textContent = "認証に成功しました！";

                await initializeCloudSync();

                authScreen.classList.add("hidden");
            }

        } catch (error) {
            console.error("認証エラー:", error);
            authMessage.textContent = error.message;
        } finally {
            authSubmit.disabled = false;
        }
    });

    // 既存ログイン状態の確認
    async function checkAuthSession() {
        const { data, error } = await supabaseClient.auth.getSession();

        if (error) {
            console.error("セッション確認エラー:", error);
            return;
        }

        if (data.session) {
            await initializeCloudSync();
            authScreen.classList.add("hidden");
        }
    }

    checkAuthSession();


    /* ========================================
       01. データ保存・共通処理
    ======================================== */

    const CLUB_KEY = "careerModeLab_club";
    const ROSTER_KEY = "careerModeLab_roster";
    const CAREERS_KEY = "careerModeLab_careers";

    function loadData(key, fallback) {
        try {
            return JSON.parse(localStorage.getItem(key)) ?? fallback;
        } catch {
            return fallback;
        }
    }

    function saveData(key, data) {
        try {
            localStorage.setItem(key, JSON.stringify(data));
            return true;
        } catch (error) {
            console.error("保存エラー:", error);
            alert("データを保存できませんでした。ブラウザの空き容量を確認してください。");
            return false;
        }
    }

    function createId() {
        return window.crypto?.randomUUID
            ? window.crypto.randomUUID()
            : Date.now().toString() + Math.random().toString(36).slice(2);
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function setText(id, value) {
        const element = document.getElementById(id);
        if (element) element.textContent = value;
    }

    function formatMoney(value) {
        return "€" + Number(value || 0).toLocaleString("ja-JP", {
            maximumFractionDigits: 1
        }) + "M";
    }

    function randomNumber(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function randomItem(array) {
        return array[randomNumber(0, array.length - 1)];
    }

    function formatDate(value) {
        if (!value) return "--";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "--";

        return date.toLocaleDateString("ja-JP", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        });
    }

    /* ========================================
       02. キャリアデータ
    ======================================== */

    let careerData = loadData(CAREERS_KEY, null);

    if (!careerData || !Array.isArray(careerData.careers)) {
        const oldClub = loadData(CLUB_KEY, null);
        const oldPlayers = loadData(ROSTER_KEY, []);

        careerData = {
            activeCareerId: null,
            careers: []
        };

        if (oldClub) {
            const firstCareer = {
                id: createId(),
                name: oldClub.name || "マイクラブ",
                league: oldClub.league || "",
                country: oldClub.country || "",
                season: oldClub.season || "2026/27",
                createdAt: oldClub.createdAt || new Date().toISOString(),
                status: "active",
                players: Array.isArray(oldPlayers) ? oldPlayers : [],
                retiredAt: null,
                transferHistory: [],
                releaseHistory: [],
                missions: [],
                missionHistory: [],
                missionRewards: []
            };

            careerData.careers.push(firstCareer);
            careerData.activeCareerId = firstCareer.id;
        }

        saveData(CAREERS_KEY, careerData);
    }

    careerData.careers.forEach(career => {
        if (!Array.isArray(career.players)) career.players = [];
        if (!Array.isArray(career.transferHistory)) career.transferHistory = [];
        if (!Array.isArray(career.releaseHistory)) career.releaseHistory = [];
        if (!Array.isArray(career.missions)) career.missions = [];
        if (!Array.isArray(career.missionHistory)) career.missionHistory = [];
        if (!Array.isArray(career.missionRewards)) career.missionRewards = [];
        if (!career.status) career.status = "active";
        if (!career.id) career.id = createId();
    });

    let activeCareer = careerData.careers.find(
        career => career.id === careerData.activeCareerId
    ) || null;

    let club = activeCareer;
    let players = activeCareer ? activeCareer.players : [];

    function isRetired() {
        return activeCareer?.status === "retired";
    }

    // ========================================
    // 初回クラウド同期
    // ========================================

    async function initializeCloudSync() {
        try {
            const { data: sessionData, error: sessionError } =
                await supabaseClient.auth.getSession();

            if (sessionError) throw sessionError;

            const user = sessionData.session?.user;
            if (!user) return;

            const { data: cloudData, error: fetchError } =
                await supabaseClient
                    .from("career_mode_data")
                    .select("user_id, data, updated_at")
                    .eq("user_id", user.id)
                    .maybeSingle();

            if (fetchError) throw fetchError;

            // クラウドにデータがない場合
            // 現在のPCのデータを初回保存する
            if (!cloudData) {
                const saved = await saveCareerDataToCloud();

                if (!saved) {
                    throw new Error("初回クラウド保存に失敗しました。");
                }

                cloudSyncReady = true;
                console.log("初回クラウド保存完了");
                return;
            }


            // クラウドに既存データがある場合
            cloudSyncReady = false;

            const remoteCareerData = cloudData.data?.careers;

            if (
                !remoteCareerData ||
                !Array.isArray(remoteCareerData.careers)
            ) {
                throw new Error("クラウドのデータ形式が正しくありません。");
            }

            const shouldDownload = confirm(
                "クラウドに既存のキャリアデータがあります。\n\n" +
                "クラウドのデータをこの端末に読み込みますか？\n\n" +
                "※ 読み込むと、この端末の現在のデータは置き換わります。"
            );

            if (shouldDownload) {
                careerData = remoteCareerData;

                if (!saveData(CAREERS_KEY, careerData)) {
                    throw new Error("ローカルへの保存に失敗しました。");
                }

                activateCareer(careerData.activeCareerId);

                cloudSyncReady = true;

                console.log("クラウドデータの読み込み完了");
            } else {
                console.log("クラウド同期は保留中です。");
            }


        } catch (error) {
            cloudSyncReady = false;
            console.error("初回同期エラー:", error);
            alert("クラウド同期の準備に失敗しました。Consoleを確認してください。");
        }
    }



    function saveCareers() {
        if (activeCareer) {
            activeCareer.players = players;
            careerData.activeCareerId = activeCareer.id;
        }

        const saved = saveData(CAREERS_KEY, careerData);

        // ローカル保存に成功した場合のみクラウド保存を予約
        if (saved && cloudSyncReady) {
            scheduleCloudSave();
        }

        return saved;
    }


    /* ========================================
       SETTINGS - DATA BACKUP
    ======================================== */

    function createDataBackup() {
        const backup = {
            appName: "CAREER MODE LAB",
            backupVersion: 1,
            createdAt: new Date().toISOString(),
            data: {
                careers: loadData(CAREERS_KEY, null),
                club: loadData(CLUB_KEY, null),
                roster: loadData(ROSTER_KEY, []),
                seasonStats: loadData("careerModeLab_seasonStats", [])
            }
        };

        const blob = new Blob(
            [JSON.stringify(backup, null, 2)],
            { type: "application/json" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = `career-mode-lab-backup-${new Date().toISOString().slice(0, 10)}.json`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);

        alert("バックアップを作成しました！");
    }

    function restoreDataBackup(file) {
        if (!file) return;

        const reader = new FileReader();

        reader.onload = function () {
            try {
                const backup = JSON.parse(reader.result);

                if (
                    backup.appName !== "CAREER MODE LAB" ||
                    backup.backupVersion !== 1 ||
                    !backup.data ||
                    !backup.data.careers ||
                    !Array.isArray(backup.data.careers.careers)
                ) {
                    alert("正しいバックアップファイルではありません。");
                    return;
                }

                const confirmed = confirm(
                    "バックアップを復元しますか？\n\n現在のデータはバックアップの内容に置き換わります。\n復元前に現在のデータもバックアップすることをおすすめします。"
                );

                if (!confirmed) return;

                if (!saveData(CAREERS_KEY, backup.data.careers)) return;
                if (!saveData(CLUB_KEY, backup.data.club)) return;
                if (!saveData(ROSTER_KEY, backup.data.roster)) return;

                localStorage.removeItem("careerModeLab_seasonStats");

                alert("データを復元しました。\n画面を再読み込みします。");

                location.reload();

            } catch (error) {
                console.error("復元エラー:", error);
                alert("ファイルの読み込みに失敗しました。");
            }
        };

        reader.readAsText(file);
    }

    const backupButton = document.getElementById("backup-data-button");
    const restoreButton = document.getElementById("restore-data-button");
    const restoreFileInput = document.getElementById("restore-data-file");

    if (backupButton) {
        backupButton.addEventListener("click", createDataBackup);
    }

    if (restoreButton && restoreFileInput) {
        restoreButton.addEventListener("click", () => {
            restoreFileInput.click();
        });

        restoreFileInput.addEventListener("change", () => {
            const file = restoreFileInput.files[0];

            if (file) {
                restoreDataBackup(file);
            }

            restoreFileInput.value = "";
        });
    }



    function syncOldData() {
        if (!activeCareer) return;

        saveData(CLUB_KEY, {
            name: activeCareer.name,
            league: activeCareer.league,
            country: activeCareer.country,
            season: activeCareer.season,
            createdAt: activeCareer.createdAt
        });

        saveData(ROSTER_KEY, players);
    }

    function activateCareer(careerId) {
        const career = careerData.careers.find(
            item => item.id === careerId
        );

        if (!career) return;

        activeCareer = career;
        club = career;
        players = career.players;

        if (!Array.isArray(activeCareer.transferHistory)) {
            activeCareer.transferHistory = [];
        }

        if (!Array.isArray(activeCareer.releaseHistory)) {
            activeCareer.releaseHistory = [];
        }

        if (!Array.isArray(activeCareer.missions)) {
            activeCareer.missions = [];
        }

        if (!Array.isArray(activeCareer.missionHistory)) {
            activeCareer.missionHistory = [];
        }

        if (!Array.isArray(activeCareer.missionRewards)) {
            activeCareer.missionRewards = [];
        }

        careerData.activeCareerId = career.id;

        if (!saveCareers()) return;

        displayClub();
        renderPlayers();
        renderCareerManagement();
        updateCareerStatus();
        renderHistory();
        renderDashboardRecentHistory();
        renderChallenges();

        showScreen("dashboard");
    }

    /* ========================================
       03. 画面要素
    ======================================== */

    const setupScreen = document.getElementById("setup-screen");
    const dashboardScreen = document.getElementById("dashboard-screen");
    const clubScreen = document.getElementById("club-screen");
    const otherScreen = document.getElementById("other-screen");
    const careersScreen = document.getElementById("careers-screen");
    const transferScreen = document.getElementById("transfer-screen");
    const releaseScreen = document.getElementById("release-screen");
    const historyScreen = document.getElementById("history-screen");
    const challengeScreen = document.getElementById("challenge-screen");
    const seasonStatsScreen = document.getElementById("season-stats-screen");
    const clubLegendsScreen = document.getElementById("club-legends-screen");
    const settingsScreen = document.getElementById("settings-screen");

    const setupForm = document.getElementById("club-form");

    const playerModal = document.getElementById("player-modal");
    const playerForm = document.getElementById("player-form");

    const careerModal = document.getElementById("career-modal");
    const careerForm = document.getElementById("new-career-form");

    const playerList = document.getElementById("player-list");
    const emptyMessage = document.getElementById("empty-player-message");

    const searchInput = document.getElementById("player-search");
    const positionFilter = document.getElementById("position-filter");

    const addButton = document.getElementById("add-player-button");
    const navItems = document.querySelectorAll(".nav-item");

    /* ========================================
       04. クラブ情報
    ======================================== */

    function displayClub() {
        if (!club) return;

        setText("dashboard-club", club.name);

        setText(
            "dashboard-league",
            [club.league, club.country].filter(Boolean).join(" / ")
        );

        setText("dashboard-season", club.season);
        setText("topbar-season", club.season);

        updateSeasonLabel();
    }

    function updateSeasonLabel() {
        const seasonLabel = document.querySelector(".season-label");

        if (seasonLabel && club) {
            seasonLabel.textContent = club.season;
        }
    }

    function getNextSeasonLabel(season) {
        const match = String(season || "").match(/^(\d{4})\/(\d{2}|\d{4})$/);

        if (!match) return null;

        const nextYear = Number(match[1]) + 1;

        return `${nextYear}/${String((nextYear + 1) % 100).padStart(2, "0")}`;
    }
    // シーズンの開始年を取得
    function getSeasonStartYear(season) {
        const match = String(season || "").match(/^(\d{4})\/(\d{2}|\d{4})$/);

        if (!match) return null;

        return Number(match[1]);
    }


    // 選手の現在年齢を計算
    function calculatePlayerAge(player, currentSeason) {
        const currentYear = getSeasonStartYear(currentSeason);

        if (currentYear === null) {
            return Number(player.age) || 0;
        }

        // 基準情報がない既存選手は現在の年齢を基準にする
        if (
            player.baseAge === undefined ||
            player.baseSeason === undefined ||
            getSeasonStartYear(player.baseSeason) === null
        ) {
            player.baseAge = Number(player.age) || 0;
            player.baseSeason = currentSeason;
        }

        const baseYear = getSeasonStartYear(player.baseSeason);

        return Math.max(
            0,
            Number(player.baseAge) + (currentYear - baseYear)
        );
    }


    // 全選手の年齢を更新
    function updatePlayersAge() {
        if (!activeCareer) return;

        players.forEach(player => {
            player.age = calculatePlayerAge(player, activeCareer.season);
        });
    }

    function advanceToNextSeason() {
        if (!activeCareer) {
            alert("キャリアが選択されていません。");
            return;
        }

        const currentSeason = activeCareer.season;
        const nextSeason = getNextSeasonLabel(currentSeason);

        if (!nextSeason) {
            alert("シーズンの形式を読み取れません。例：2026/27");
            return;
        }

        if (!confirm(`${currentSeason} から ${nextSeason} へ進みますか？\n\nクラブ・選手・過去の成績は引き継がれます。`)) {
            return;
        }


        // 既存選手の基準年齢を記録
        updatePlayersAge();

        activeCareer.season = nextSeason;
        club = activeCareer;

        // 新シーズンの年齢に更新
        updatePlayersAge();

        if (!saveCareers()) return;

        syncOldData();
        displayClub();

        alert(`${nextSeason} シーズンへ移行しました！`);
    }

    document.getElementById("next-season-button")?.addEventListener("click", advanceToNextSeason);



    /* ========================================
       05. 移籍履歴
    ======================================== */

    function getAllHistory() {
        if (!activeCareer) return [];

        const acquisitions = Array.isArray(activeCareer.transferHistory)
            ? activeCareer.transferHistory
            : [];

        const releases = Array.isArray(activeCareer.releaseHistory)
            ? activeCareer.releaseHistory
            : [];

        const acquisitionHistory = acquisitions.map(item => ({
            id: item.id,
            type: "獲得",
            playerId: item.playerId,
            playerName: item.playerName || "名前未登録",
            position: item.position || "",
            ovr: item.ovr ?? "",
            age: item.age ?? "",
            transferFee: Number(item.transferFee || 0),
            season: item.season || activeCareer.season || "--",
            period: item.period || "",
            date: item.acquiredAt || item.date || ""
        }));

        const releaseHistory = releases.map(item => ({
            id: item.id,
            type: item.type || "放出",
            playerId: item.playerId,
            playerName: item.playerName || "名前未登録",
            position: item.position || "",
            ovr: item.ovr ?? "",
            age: item.age ?? "",
            transferFee: Number(item.transferFee || 0),
            season: item.season || activeCareer.season || "--",
            period: item.period || "",
            date: item.releasedAt || item.date || ""
        }));

        return [...acquisitionHistory, ...releaseHistory].sort(
            (a, b) => new Date(b.date || 0) - new Date(a.date || 0)
        );
    }

    function getHistoryTypeClass(type) {
        if (type === "獲得") return "history-acquisition";
        if (type === "強制放出" || type === "ミッション強制放出") {
            return "history-forced";
        }
        if (type === "任意放出") return "history-optional";
        return "";
    }

    function createHistoryCard(item, isRecent = false) {
        return `
        <article class="history-card ${isRecent ? "recent-history-card" : ""}">
            <div class="history-card-top">
                <span class="history-type ${getHistoryTypeClass(item.type)}">
                    ${escapeHTML(item.type)}
                </span>
                <span class="history-season">
                    ${escapeHTML(item.season)} SEASON
                </span>
            </div>

            <div class="history-player-info">
                <div class="history-player-main">
                    <strong class="history-player-name">
                        ${escapeHTML(item.playerName)}
                    </strong>
                    <div class="history-player-meta">
                        <span>${escapeHTML(item.position || "--")}</span>
                        <span>${item.age !== "" ? escapeHTML(item.age) + "歳" : "--"}</span>
                    </div>
                </div>

                <div class="history-ovr">
                    <strong>${escapeHTML(item.ovr || "--")}</strong>
                    <small>OVR</small>
                </div>
            </div>

            <div class="history-card-bottom">
                <div class="history-fee">
                    <span>移籍金</span>
                    <strong>${formatMoney(item.transferFee)}</strong>
                </div>

                ${item.period ? `
                    <span class="history-period">
                        ${escapeHTML(item.period)}移籍
                    </span>
                ` : ""}
            </div>

            <div class="history-edit-area">
                <button
                    type="button"
                    class="history-edit-button"
                    data-history-id="${escapeHTML(item.id)}"
                    data-history-type="${item.type === "獲得" ? "acquisition" : "release"}"
                >
                    金額を編集
                </button>
            </div>
        </article>
    `;
    }
    function editHistoryTransferFee(historyId, historyType) {
        if (!activeCareer) return;

        const historyArray = historyType === "acquisition"
            ? activeCareer.transferHistory
            : activeCareer.releaseHistory;

        const historyItem = historyArray.find(
            item => String(item.id) === String(historyId)
        );

        if (!historyItem) {
            alert("履歴が見つかりませんでした。");
            return;
        }

        const newFee = prompt(
            `${historyItem.playerName} の移籍金を入力してください。\n単位：現在の移籍金と同じ`,
            historyItem.transferFee ?? 0
        );

        if (newFee === null) return;

        const normalizedFee = newFee.replace(/,/g, "").trim();

        if (normalizedFee === "" || !Number.isFinite(Number(normalizedFee)) || Number(normalizedFee) < 0) {
            alert("0以上の有効な金額を入力してください。");
            return;
        }

        historyItem.transferFee = Number(normalizedFee);

        saveCareers();
        renderHistory();

        alert("移籍金を更新しました！");
    }

    function renderHistory() {
        const historyList = document.getElementById("history-list");

        if (!historyList) return;

        const allHistory = getAllHistory();



        const typeFilter =
            document.getElementById("history-type-filter")?.value || "ALL";

        const seasonFilter =
            document.getElementById("history-season-filter")?.value || "ALL";
        // シーズン別の移籍金額集計
        const financeHistory = seasonFilter === "ALL"
            ? allHistory
            : allHistory.filter(item => item.season === seasonFilter);

        const totalAcquisition = financeHistory
            .filter(item => item.type === "獲得")
            .reduce((sum, item) => sum + Number(item.transferFee || 0), 0);

        const totalSales = financeHistory
            .filter(item => item.type !== "獲得")
            .reduce((sum, item) => sum + Number(item.transferFee || 0), 0);

        const financeSummary = document.getElementById("history-finance-summary");

        const netBalance = totalSales - totalAcquisition;

        const financeHTML = `
    <div class="history-finance-card">
        <div class="history-finance-label">合計獲得金額</div>
        <div class="history-finance-value acquisition">
            ${formatMoney(totalAcquisition)}
        </div>
    </div>

    <div class="history-finance-card">
        <div class="history-finance-label">合計売却金額</div>
        <div class="history-finance-value sales">
            ${formatMoney(totalSales)}
        </div>
    </div>

    <div class="history-finance-card">
        <div class="history-finance-label">移籍収支</div>
        <div class="history-finance-value ${netBalance >= 0 ? "sales" : "acquisition"}">
            ${netBalance > 0 ? "+" : ""}${formatMoney(netBalance)}
        </div>
        <div class="history-finance-label">
            ${netBalance >= 0 ? "黒字" : "赤字"}
        </div>
    </div>
`;

        if (financeSummary) {
            financeSummary.innerHTML = financeHTML;
        } else {
            historyList.insertAdjacentHTML(
                "beforebegin",
                `<div id="history-finance-summary">${financeHTML}</div>`
            );
        }
        const keyword =
            document.getElementById("history-search")?.value.trim().toLowerCase() || "";

        const acquisitions = allHistory.filter(item => item.type === "獲得").length;

        const forced = allHistory.filter(item =>
            item.type === "強制放出" || item.type === "ミッション強制放出"
        ).length;

        const optional = allHistory.filter(item => item.type === "任意放出").length;

        setText("history-total-count", allHistory.length);
        setText("history-transfer-count", acquisitions);
        setText("history-forced-count", forced);
        setText("history-optional-count", optional);

        const seasonSelect = document.getElementById("history-season-filter");

        if (seasonSelect) {
            const currentValue = seasonSelect.value;

            const seasons = [...new Set(
                allHistory
                    .map(item => item.season)
                    .filter(season => season && season !== "--")
            )];

            seasonSelect.innerHTML = `
                <option value="ALL">すべてのシーズン</option>
                ${seasons.map(season => `
                    <option value="${escapeHTML(season)}">
                        ${escapeHTML(season)}
                    </option>
                `).join("")}
            `;

            if (seasons.includes(currentValue)) {
                seasonSelect.value = currentValue;
            }
        }

        const filtered = allHistory.filter(item => {
            const matchesType =
                typeFilter === "ALL" || item.type === typeFilter;

            const matchesSeason =
                seasonFilter === "ALL" || item.season === seasonFilter;

            const matchesKeyword =
                item.playerName.toLowerCase().includes(keyword);

            return matchesType && matchesSeason && matchesKeyword;
        });

        setText("history-list-count", `${filtered.length}件の記録`);

        if (filtered.length === 0) {
            historyList.innerHTML = `
                <div class="empty-history">
                    <div>≡</div>
                    <strong>
                        ${allHistory.length === 0
                    ? "まだ移籍履歴はありません"
                    : "条件に一致する履歴がありません"}
                    </strong>
                    <p>
                        ${allHistory.length === 0
                    ? "選手を獲得・放出すると、ここに記録されます。"
                    : "検索条件や絞り込みを変更してください。"}
                    </p>
                </div>
            `;
        } else {
            const acquiredPlayers = filtered.filter(
                item => item.type === "獲得"
            );

            const soldPlayers = filtered.filter(
                item => item.type !== "獲得"
            );

            historyList.innerHTML = `
        <div class="history-group">
            <div class="history-group-header">
                <h3>獲得選手</h3>
                <span>${acquiredPlayers.length}名</span>
            </div>

            <div class="history-group-list">
                ${acquiredPlayers.length
                    ? acquiredPlayers.map(item => createHistoryCard(item)).join("")
                    : `<p class="empty-history">獲得選手はいません。</p>`
                }
            </div>
        </div>

        <div class="history-group">
            <div class="history-group-header">
                <h3>売却・放出選手</h3>
                <span>${soldPlayers.length}名</span>
            </div>

            <div class="history-group-list">
                ${soldPlayers.length
                    ? soldPlayers.map(item => createHistoryCard(item)).join("")
                    : `<p class="empty-history">売却・放出選手はいません。</p>`
                }
            </div>
        </div>
        `;
        }

        renderDashboardRecentHistory();

        historyList.querySelectorAll(".history-edit-button").forEach(button => {
            button.addEventListener("click", () => {
                editHistoryTransferFee(
                    button.dataset.historyId,
                    button.dataset.historyType
                );
            });
        });
    }

    function renderDashboardRecentHistory() {
        const container = document.getElementById("dashboard-recent-history");

        if (!container) return;

        const history = getAllHistory().slice(0, 3);

        if (history.length === 0) {
            container.innerHTML = `
                <div class="empty-history">
                    <div>≡</div>
                    <strong>まだ履歴はありません</strong>
                    <p>選手を獲得・放出すると、ここに表示されます。</p>
                </div>
            `;
            return;
        }

        container.innerHTML = history
            .map(item => createHistoryCard(item, true))
            .join("");
    }

    const historySearch = document.getElementById("history-search");
    const historyTypeFilter = document.getElementById("history-type-filter");
    const historySeasonFilter = document.getElementById("history-season-filter");

    if (historySearch) {
        historySearch.addEventListener("input", renderHistory);
    }

    if (historyTypeFilter) {
        historyTypeFilter.addEventListener("change", renderHistory);
    }

    if (historySeasonFilter) {
        historySeasonFilter.addEventListener("change", renderHistory);
    }

    /* ========================================
       06. 初回クラブ登録
    ======================================== */

    if (setupForm) {
        setupForm.addEventListener("submit", event => {
            event.preventDefault();

            const name = document.getElementById("club-name").value.trim();

            if (!name) {
                alert("クラブ名を入力してください。");
                return;
            }

            const newCareer = {
                id: createId(),
                name,
                league: document.getElementById("club-league").value.trim(),
                country: document.getElementById("club-country").value.trim(),
                season: document.getElementById("club-season").value,
                createdAt: new Date().toISOString(),
                status: "active",
                players: [],
                transferHistory: [],
                releaseHistory: [],
                missions: [],
                missionHistory: [],
                missionRewards: [],
                retiredAt: null
            };

            careerData.careers.push(newCareer);
            careerData.activeCareerId = newCareer.id;

            if (!saveData(CAREERS_KEY, careerData)) return;

            activeCareer = newCareer;
            club = newCareer;
            players = newCareer.players;

            syncOldData();
            setupForm.reset();

            displayClub();
            renderPlayers();
            renderCareerManagement();
            renderHistory();
            renderChallenges();

            showScreen("dashboard");
        });
    }

    /* ========================================
       07. キャリア管理
    ======================================== */

    function renderCareerManagement() {
        const activeContainer = document.getElementById("active-career-container");
        const otherContainer = document.getElementById("other-careers-container");
        const retiredContainer = document.getElementById("retired-careers-container");

        if (!activeContainer || !otherContainer || !retiredContainer) return;

        const otherCareers = careerData.careers.filter(career =>
            career.id !== careerData.activeCareerId &&
            career.status !== "retired"
        );

        const retiredCareers = careerData.careers.filter(career =>
            career.status === "retired"
        );

        function createCareerCard(career, type) {
            const playerCount = career.players?.length || 0;

            const created = career.createdAt
                ? new Date(career.createdAt).toLocaleDateString("ja-JP")
                : "--";

            const isCurrent = type === "current";
            const isRetiredCareer = type === "retired";

            let statusText = "進行中";

            if (isCurrent) statusText = "現在プレイ中";
            if (isRetiredCareer) statusText = "引退済み";

            let buttonHTML = "";

            if (!isCurrent) {
                buttonHTML = `
                    <button class="career-switch-button"
                        data-career-switch="${escapeHTML(career.id)}">
                        ${isRetiredCareer ? "キャリアを見る" : "このキャリアに切り替える"}
                    </button>
                `;
            } else {
                buttonHTML = `
                    <button class="career-switch-button" disabled>
                        選択中
                    </button>
                `;
            }

            if (isCurrent && !isRetiredCareer) {
                buttonHTML += `
                    <button class="career-retire-button"
                        data-career-retire="${escapeHTML(career.id)}">
                        キャリアを引退する
                    </button>
                `;
            }

            buttonHTML += `
                <button class="career-delete-button"
                    data-career-delete="${escapeHTML(career.id)}">
                    削除
                </button>
            `;

            return `
                <div class="career-card ${isCurrent ? "active-career" : ""} ${isRetiredCareer ? "retired-career" : ""}">
                    <div class="career-card-top">
                        <span class="career-status ${isRetiredCareer ? "retired" : ""}">
                            ${statusText}
                        </span>
                    </div>

                    <div class="career-card-info">
                        <h3>${escapeHTML(career.name)}</h3>
                        <p>
                            ${escapeHTML(career.league || "リーグ未設定")}
                            ${career.country ? " / " + escapeHTML(career.country) : ""}
                        </p>

                        <div class="career-card-details">
                            <span>シーズン：${escapeHTML(career.season)}</span>
                            <span>選手数：${playerCount}人</span>
                            <span>開始日：${created}</span>
                        </div>
                    </div>

                    <div class="career-card-actions">
                        ${buttonHTML}
                    </div>
                </div>
            `;
        }

        activeContainer.innerHTML = activeCareer
            ? createCareerCard(activeCareer, "current")
            : `<p>現在選択されているキャリアはありません。</p>`;

        otherContainer.innerHTML = otherCareers.length
            ? otherCareers.map(career => createCareerCard(career, "other")).join("")
            : `<p class="career-empty">ほかのキャリアはありません。</p>`;

        retiredContainer.innerHTML = retiredCareers.length
            ? retiredCareers.map(career => createCareerCard(career, "retired")).join("")
            : `<p class="career-empty">引退したキャリアはありません。</p>`;
    }

    function deleteCareer(careerId) {
        const career = careerData.careers.find(
            item => item.id === careerId
        );

        if (!career) return;

        const isCurrent = activeCareer?.id === careerId;

        if (!confirm(
            `「${career.name}」を削除しますか？\n\n` +
            `所属選手・移籍履歴・キャリア情報もすべて削除されます。\nこの操作は元に戻せません。`
        )) return;

        const previousCareers = [...careerData.careers];
        const previousActiveId = careerData.activeCareerId;

        careerData.careers = careerData.careers.filter(
            item => item.id !== careerId
        );

        if (isCurrent) {
            activeCareer = null;
            club = null;
            players = [];

            careerData.activeCareerId = null;
        }

        if (!saveData(CAREERS_KEY, careerData)) {
            careerData.careers = previousCareers;
            careerData.activeCareerId = previousActiveId;

            activeCareer = careerData.careers.find(
                item => item.id === previousActiveId
            ) || null;

            club = activeCareer;
            players = activeCareer?.players || [];

            return;
        }

        if (isCurrent) {
            const nextCareer = careerData.careers.find(
                item => item.status === "active"
            ) || careerData.careers[0];

            if (nextCareer) {
                activateCareer(nextCareer.id);
            } else {
                saveData(CLUB_KEY, null);
                saveData(ROSTER_KEY, []);
                displayClub();
                renderPlayers();
                showScreen("setup");
            }
        }

        renderCareerManagement();
        alert("キャリアを削除しました。");
    }

    if (careersScreen) {
        careersScreen.addEventListener("click", event => {
            const switchButton = event.target.closest("[data-career-switch]");
            const retireButton = event.target.closest("[data-career-retire]");
            const deleteButton = event.target.closest("[data-career-delete]");

            if (switchButton) {
                const career = careerData.careers.find(
                    item => item.id === switchButton.dataset.careerSwitch
                );

                if (!career) return;

                const message = career.status === "retired"
                    ? `${career.name} は引退済みです。閲覧専用で表示しますか？`
                    : `${career.name} に切り替えますか？`;

                if (confirm(message)) activateCareer(career.id);
                return;
            }

            if (retireButton) {
                const career = careerData.careers.find(
                    item => item.id === retireButton.dataset.careerRetire
                );

                if (!career || career.status === "retired") return;

                if (!confirm(
                    `${career.name} を引退させますか？\n\n引退後は閲覧専用になります。`
                )) return;

                career.status = "retired";
                career.retiredAt = new Date().toISOString();

                if (!saveCareers()) return;

                renderCareerManagement();
                updateCareerStatus();
                renderPlayers();
                renderTransferMission();
                renderReleaseScreen();
                renderChallenges();

                alert("キャリアを引退させました。");
                return;
            }

            if (deleteButton) {
                deleteCareer(deleteButton.dataset.careerDelete);
            }
        });
    }

    /* ========================================
       08. 新しいキャリア作成
    ======================================== */

    const newCareerButton = document.getElementById("new-career-button");
    const closeCareerButton = document.getElementById("close-career-modal");
    const cancelCareerButton = document.getElementById("cancel-career-button");

    function openCareerModal() {
        if (!careerModal || !careerForm) return;

        careerForm.reset();
        careerModal.classList.remove("hidden");

        document.getElementById("new-career-club")?.focus();
    }

    function closeCareerModal() {
        careerModal?.classList.add("hidden");
    }

    if (newCareerButton) {
        newCareerButton.addEventListener("click", openCareerModal);
    }

    if (closeCareerButton) {
        closeCareerButton.addEventListener("click", closeCareerModal);
    }

    if (cancelCareerButton) {
        cancelCareerButton.addEventListener("click", closeCareerModal);
    }

    if (careerModal) {
        careerModal.addEventListener("click", event => {
            if (event.target === careerModal) closeCareerModal();
        });
    }

    if (careerForm) {
        careerForm.addEventListener("submit", event => {
            event.preventDefault();

            const name = document.getElementById("new-career-club").value.trim();

            if (!name) {
                alert("クラブ名を入力してください。");
                return;
            }

            const newCareer = {
                id: createId(),
                name,
                league: document.getElementById("new-career-league").value.trim(),
                country: document.getElementById("new-career-country").value.trim(),
                season: document.getElementById("new-career-season").value,
                createdAt: new Date().toISOString(),
                status: "active",
                players: [],
                transferHistory: [],
                releaseHistory: [],
                missions: [],
                missionHistory: [],
                missionRewards: [],
                retiredAt: null
            };

            careerData.careers.push(newCareer);
            careerData.activeCareerId = newCareer.id;

            if (!saveData(CAREERS_KEY, careerData)) return;

            activeCareer = newCareer;
            club = newCareer;
            players = newCareer.players;

            syncOldData();
            closeCareerModal();

            displayClub();
            renderPlayers();
            renderCareerManagement();
            renderHistory();
            renderChallenges();

            showScreen("dashboard");
        });
    }

    /* ========================================
       09. 画面切り替え
    ======================================== */

    const pageNames = {
        dashboard: "ダッシュボード",
        careers: "キャリア管理",
        club: "マイクラブ",
        players: "選手データベース",
        transfer: "獲得ルーレット",
        release: "放出ルーレット",
        challenge: "ミッション",
        history: "移籍履歴",
        seasonStats: "シーズン成績",
        clubLegends: "CLUB LEGENDS",
        settings: "設定"

    };

    function showScreen(page) {
        [
            setupScreen,
            dashboardScreen,
            clubScreen,
            otherScreen,
            careersScreen,
            transferScreen,
            releaseScreen,
            historyScreen,
            challengeScreen,
            seasonStatsScreen,
            clubLegendsScreen,
            settingsScreen
        ].forEach(screen => {
            screen?.classList.add("hidden");
        });

        if (page === "dashboard" && dashboardScreen) {
            dashboardScreen.classList.remove("hidden");
            renderDashboardRecentHistory();

        } else if ((page === "club" || page === "players") && clubScreen) {
            clubScreen.classList.remove("hidden");
            renderPlayers();
            updateCareerStatus();

        } else if (page === "careers" && careersScreen) {
            careersScreen.classList.remove("hidden");
            renderCareerManagement();

        } else if (page === "transfer" && transferScreen) {
            transferScreen.classList.remove("hidden");
            renderTransferMission();

        } else if (page === "release" && releaseScreen) {
            releaseScreen.classList.remove("hidden");
            renderReleaseScreen();

        } else if (page === "history" && historyScreen) {
            historyScreen.classList.remove("hidden");
            renderHistory();

        } else if (page === "challenge" && challengeScreen) {
            challengeScreen.classList.remove("hidden");
            renderChallenges();
        } else if (page === "seasonStats" && seasonStatsScreen) {
            seasonStatsScreen.classList.remove("hidden");
            renderSeasonStats();
        } else if (page === "clubLegends" && clubLegendsScreen) {
            clubLegendsScreen.classList.remove("hidden");
            renderClubLegends();
        } else if (page === "settings" && settingsScreen) {
            settingsScreen.classList.remove("hidden");
        } else if (page === "setup" && setupScreen) {
            setupScreen.classList.remove("hidden");

        } else if (otherScreen) {
            otherScreen.classList.remove("hidden");

            const title = document.getElementById("other-title");

            if (title) {
                title.innerHTML =
                    `${escapeHTML(pageNames[page] || page)}<span>.</span>`;
            }
        }

        navItems.forEach(item => {
            item.classList.toggle("active", item.dataset.page === page);
        });

        setText("breadcrumb-page", pageNames[page] || page);
    }

    navItems.forEach(item => {
        item.addEventListener("click", event => {
            event.preventDefault();

            const page = item.dataset.page;
            if (page) showScreen(page);
        });
    });

    document.querySelectorAll("[data-page]").forEach(button => {
        if (button.classList.contains("nav-item")) return;

        button.addEventListener("click", () => {
            const page = button.dataset.page;
            if (page) showScreen(page);
        });
    });

    /* ========================================
       10. 引退キャリアの編集制限
    ======================================== */

    function updateCareerStatus() {
        const readonly = isRetired();

        if (addButton) {
            addButton.disabled = readonly;
            addButton.style.opacity = readonly ? ".35" : "1";
            addButton.style.cursor = readonly ? "not-allowed" : "pointer";
        }

        document.getElementById("career-readonly-note")?.remove();

        if (readonly && clubScreen) {
            const notice = document.createElement("div");

            notice.id = "career-readonly-note";
            notice.className = "career-readonly-note";
            notice.textContent = "このキャリアは引退済みです。選手データの閲覧のみ可能です。";

            const target = clubScreen.querySelector(".welcome-area") || clubScreen.firstElementChild;

            if (target) target.insertAdjacentElement("afterend", notice);
        }
    }

    /* ========================================
       11. 選手データ集計・一覧
    ======================================== */

    function updatePlayerStats() {
        const count = players.length;

        const averageOVR = count
            ? players.reduce((sum, player) => sum + Number(player.ovr || 0), 0) / count
            : 0;

        const averageAge = count
            ? players.reduce((sum, player) => sum + Number(player.age || 0), 0) / count
            : 0;

        const totalTransferFee = players.reduce(
            (sum, player) => sum + Number(player.transferFee || 0), 0
        );

        setText("club-total-players", count);
        setText("club-average-ovr", count ? averageOVR.toFixed(1) : "--");
        setText("club-average-age", count ? averageAge.toFixed(1) : "--");
        setText("club-total-transfer-fee", formatMoney(totalTransferFee));
        setText("dashboard-player-count", String(count).padStart(2, "0"));
        setText("club-list-count", `${count}人の選手`);
    }
    // 選手の通算成績を取得
    function getPlayerCareerStats(player) {
        const seasons = loadSeasonStats();

        const records = seasons.flatMap(season =>
            (Array.isArray(season.players) ? season.players : [])
                .filter(record => {
                    if (record.clubPlayerId) {
                        return String(record.clubPlayerId) === String(player.id);
                    }

                    // 旧データなどIDがない場合は選手名で照合
                    return record.name === player.name;
                })
        );

        const total = key => records.reduce(
            (sum, record) => sum + (Number(record[key]) || 0),
            0
        );

        const ratingRecords = records.filter(
            record => Number(record.mvps) > 0
        );

        const averageRating = ratingRecords.length
            ? ratingRecords.reduce(
                (sum, record) => sum + Number(record.mvps), 0
            ) / ratingRecords.length
            : 0;

        return {
            appearances: total("appearances"),
            goals: total("goals"),
            assists: total("assists"),
            cleanSheets: total("cleanSheets"),
            averageRating
        };
    }


    // 通算成績の表示
    function renderPlayerCareerStats(player) {
        const stats = getPlayerCareerStats(player);

        return `
        <div class="player-career-stats">
            <span>通算 ${stats.appearances}試合</span>
            <span>${stats.goals}G</span>
            <span>${stats.assists}A</span>
            <span>CS ${stats.cleanSheets}</span>
            <span>評価 ${stats.averageRating
                ? stats.averageRating.toFixed(1)
                : "--"}</span>
        </div>
    `;
    }
    function renderPlayers() {
        if (!playerList) return;

        const keyword = searchInput?.value.trim().toLowerCase() || "";
        const position = positionFilter?.value || "ALL";
        const readonly = isRetired();

        const positionGroups = [
            { name: "GOALKEEPERS", label: "GK", positions: ["GK"] },
            { name: "DEFENDERS", label: "DF", positions: ["CB", "LB", "RB", "LWB", "RWB"] },
            { name: "MIDFIELDERS", label: "MF", positions: ["CDM", "CM", "CAM", "LM", "RM"] },
            { name: "FORWARDS", label: "FW", positions: ["LW", "RW", "ST", "CF"] }
        ];


        const filteredPlayers = players.filter(player => {
            const name = String(player.name || "").toLowerCase();
            const nationality = String(player.nationality || "").toLowerCase();

            const matchesKeyword =
                name.includes(keyword) || nationality.includes(keyword);

            const matchesPosition =
                position === "ALL" || player.position === position;

            return matchesKeyword && matchesPosition;
        });

        let html = "";

        positionGroups.forEach(group => {
            const groupPlayers = filteredPlayers.filter(player =>
                group.positions.includes(String(player.position || "").toUpperCase())
            );

            if (groupPlayers.length === 0) return;

            html += `
            <tr class="position-group-row">
                <td colspan="8">
                    <div class="position-group-header">
                        <span class="position-group-name">${group.name}</span>
                        <span class="position-group-count">
                            ${group.label} / ${groupPlayers.length} PLAYERS
                        </span>
                    </div>
                </td>
            </tr>
        `;

            html += groupPlayers.map(player => `
            <tr>
                <td>
                    <div class="player-name-cell">
                        <div class="player-avatar">
                            ${escapeHTML(player.position || "--")}
                        </div>
                        <div>
                            <div class="player-name">${escapeHTML(player.name)}</div>
${player.youth ? '<span class="youth-tag">YOUTH</span>' : ""}

<div class="player-height">
    ${player.height ? `${escapeHTML(player.height)} cm` : "身長未登録"}
</div>

${renderPlayerCareerStats(player)}
                        </div>
                    </div>
                </td>
                <td><span class="position-badge">${escapeHTML(player.position || "--")}</span></td>
                <td>${escapeHTML(player.age)}</td>
                <td><span class="rating-badge">${escapeHTML(player.ovr)}</span></td>
                <td class="potential-value">${player.potential ? escapeHTML(player.potential) : "--"}</td>
                <td>${escapeHTML(player.nationality || "--")}</td>
                <td class="market-value">${formatMoney(player.transferFee)}</td>
                <td>
                    <div class="player-actions">
                        ${readonly ? "" : `
                            <button class="player-edit" data-edit-id="${escapeHTML(player.id)}" title="編集">✎</button>
                            <button class="player-delete" data-delete-id="${escapeHTML(player.id)}" title="削除">×</button>
                        `}
                    </div>
                </td>
            </tr>
        `).join("");
        });

        // 分類外のポジションも表示
        const otherPlayers = filteredPlayers.filter(player =>
            !positionGroups.some(group =>
                group.positions.includes(String(player.position || "").toUpperCase())
            )
        );

        if (otherPlayers.length > 0) {
            html += `
            <tr class="position-group-row">
                <td colspan="8">
                    <div class="position-group-header">
                        <span class="position-group-name">OTHER POSITIONS</span>
                        <span class="position-group-count">${otherPlayers.length} PLAYERS</span>
                    </div>
                </td>
            </tr>
        `;

            html += otherPlayers.map(player => `
            <tr>
                <td>
                    <div class="player-name-cell">
                        <div class="player-avatar">${escapeHTML(player.position || "--")}</div>
                        <div>
                           <div class="player-name">${escapeHTML(player.name)}</div>
${player.youth ? '<span class="youth-tag">YOUTH</span>' : ""}

<div class="player-height">
    ${player.height ? `${escapeHTML(player.height)} cm` : "身長未登録"}
</div>

${renderPlayerCareerStats(player)}
                        </div>
                    </div>
                </td>
                <td><span class="position-badge">${escapeHTML(player.position || "--")}</span></td>
                <td>${escapeHTML(player.age)}</td>
                <td><span class="rating-badge">${escapeHTML(player.ovr)}</span></td>
                <td class="potential-value">${player.potential ? escapeHTML(player.potential) : "--"}</td>
                <td>${escapeHTML(player.nationality || "--")}</td>
                <td class="market-value">${formatMoney(player.transferFee)}</td>
                <td>
                    <div class="player-actions">
                        ${readonly ? "" : `
                            <button class="player-edit" data-edit-id="${escapeHTML(player.id)}" title="編集">✎</button>
                            <button class="player-delete" data-delete-id="${escapeHTML(player.id)}" title="削除">×</button>
                        `}
                    </div>
                </td>
            </tr>
        `).join("");
        }

        playerList.innerHTML = html;

        if (emptyMessage) {
            emptyMessage.classList.toggle("hidden", filteredPlayers.length > 0);

            const message = emptyMessage.querySelector("p");

            if (message) {
                message.textContent = players.length === 0
                    ? "まだ選手が登録されていません。選手を追加してください。"
                    : "条件に一致する選手が見つかりません。";
            }
        }

        updatePlayerStats();
    }


    if (searchInput) {
        searchInput.addEventListener("input", renderPlayers);
    }

    if (positionFilter) {
        positionFilter.addEventListener("change", renderPlayers);
    }

    function savePlayers() {
        if (isRetired()) {
            alert("引退済みのキャリアは編集できません。");
            return false;
        }

        if (!activeCareer) return false;

        activeCareer.players = players;

        if (saveCareers()) {
            syncOldData();
            renderPlayers();
            return true;
        }

        return false;
    }

    /* ========================================
       12. 選手登録・編集モーダル
    ======================================== */

    const closePlayerButton = document.getElementById("close-player-modal");
    const cancelPlayerButton = document.getElementById("cancel-player-button");

    const modalTitle = document.getElementById("player-modal-title");
    const editIdInput = document.getElementById("edit-player-id");
    const transferFeeInput = document.getElementById("transfer-fee");

    let transferRegistrationMode = false;

    function openPlayerModal(player = null) {
        if (!playerModal || !playerForm) return;

        if (isRetired()) {
            alert("引退済みのキャリアは編集できません。");
            return;
        }

        playerForm.reset();
        document.getElementById("player-youth").checked = false;

        if (player) {
            transferRegistrationMode = false;

            modalTitle.textContent = "選手情報を編集";
            editIdInput.value = player.id;

            document.getElementById("player-name").value = player.name;
            document.getElementById("player-age").value = player.age;
            document.getElementById("player-nationality").value = player.nationality || "";
            document.getElementById("player-youth").checked = !!player.youth;
            document.getElementById("player-position").value = player.position || "";
            document.getElementById("player-ovr").value = player.ovr;
            document.getElementById("player-potential").value = player.potential || "";
            transferFeeInput.value = Number(player.transferFee || 0);
            document.getElementById("player-foot").value = player.foot || "Right";
            document.getElementById("player-height").value = player.height || "";

        } else {
            modalTitle.textContent = transferRegistrationMode
                ? "獲得選手を登録"
                : "新しい選手を登録";

            editIdInput.value = "";
            transferFeeInput.value = "";
        }

        playerModal.classList.remove("hidden");
        document.getElementById("player-name")?.focus();
    }

    function closePlayerModal() {
        playerModal?.classList.add("hidden");

        transferRegistrationMode = false;

        if (transferFeeInput) transferFeeInput.value = "";
    }

    if (addButton) {
        addButton.addEventListener("click", () => {
            transferRegistrationMode = false;
            openPlayerModal();
        });
    }

    if (closePlayerButton) {
        closePlayerButton.addEventListener("click", closePlayerModal);
    }

    if (cancelPlayerButton) {
        cancelPlayerButton.addEventListener("click", closePlayerModal);
    }

    if (playerModal) {
        playerModal.addEventListener("click", event => {
            if (event.target === playerModal) closePlayerModal();
        });
    }

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closePlayerModal();
            closeCareerModal();
        }
    });

    /* ========================================
       13. 選手登録・更新
    ======================================== */

    if (playerForm) {
        playerForm.addEventListener("submit", event => {
            event.preventDefault();

            if (isRetired()) {
                alert("引退済みのキャリアは編集できません。");
                return;
            }

            if (!playerForm.reportValidity()) return;

            const wasTransferRegistration = transferRegistrationMode;

            const id = editIdInput.value;
            const playerName = document.getElementById("player-name").value.trim();

            if (!playerName) return;

            const transferFee = Number(transferFeeInput.value);

            if (
                !Number.isFinite(transferFee) ||
                transferFee < 0 ||
                transferFeeInput.value.trim() === ""
            ) {
                alert("獲得金額を入力してください。フリー移籍の場合は0を入力してください。");
                transferFeeInput.focus();
                return;
            }

            if (!id) {
                const duplicate = players.some(player =>
                    String(player.name).toLowerCase() === playerName.toLowerCase()
                );

                if (duplicate && !confirm(
                    "同じ名前の選手がすでに登録されています。\nそれでも登録しますか？"
                )) return;
            }

            const currentAge = Number(
                document.getElementById("player-age").value
            );

            const player = {
                id: id || createId(),
                name: playerName,
                age: currentAge,

                // 年齢自動更新用の基準情報
                baseAge: currentAge,
                baseSeason: activeCareer?.season || club?.season || "",

                nationality: document.getElementById("player-nationality").value.trim(),
                youth: document.getElementById("player-youth").checked,
                position: document.getElementById("player-position").value,
                ovr: Number(document.getElementById("player-ovr").value),
                potential:
                    Number(document.getElementById("player-potential").value) ||
                    Number(document.getElementById("player-ovr").value),
                transferFee,
                foot: document.getElementById("player-foot").value,
                height: Number(document.getElementById("player-height").value) || null
            };

            // 獲得ルーレット経由の登録
            if (wasTransferRegistration && !id) {
                const mission = activeCareer?.transferMission;

                if (!mission || mission.acquired) {
                    alert("獲得ミッションを確認できませんでした。もう一度お試しください。");
                    return;
                }

                if (!isTransferMissionEligible(mission)) {
                    alert("獲得条件が達成されていません。");
                    return;
                }

                const previousPlayers = [...players];
                const previousAcquired = mission.acquired;
                const previousAcquiredAt = mission.acquiredAt;
                const previousHistory = [...(activeCareer.transferHistory || [])];

                players.push(player);
                // 現在のシーズン成績にも新加入選手を追加
                const seasonRecords = loadSeasonStats();

                const currentSeasonStats = seasonRecords.find(
                    season => String(season.name) === String(activeCareer.season)
                );

                if (currentSeasonStats) {
                    if (!Array.isArray(currentSeasonStats.players)) {
                        currentSeasonStats.players = [];
                    }

                    const alreadyAdded = currentSeasonStats.players.some(
                        record => String(record.clubPlayerId) === String(player.id)
                    );

                    if (!alreadyAdded) {
                        currentSeasonStats.players.push({
                            id: createId(),
                            clubPlayerId: player.id,
                            name: player.name,
                            position: player.position || "",
                            appearances: 0,
                            goals: 0,
                            assists: 0,
                            cleanSheets: 0,
                            mvps: 0
                        });

                        saveSeasonStats(seasonRecords);
                    }
                }

                mission.acquired = true;
                mission.acquiredAt = new Date().toISOString();

                if (!Array.isArray(activeCareer.transferHistory)) {
                    activeCareer.transferHistory = [];
                }

                activeCareer.transferHistory.push({
                    id: createId(),
                    playerId: player.id,
                    playerName: player.name,
                    position: player.position || "",
                    ovr: player.ovr,
                    age: player.age,
                    transferFee,
                    difficulty: mission.difficulty,
                    mandatory: mission.mandatory,
                    extras: [...mission.extras],
                    completed: [...mission.completed],
                    season: activeCareer.season,
                    period: releasePeriod?.value === "winter" ? "冬" : "夏",
                    acquiredAt: mission.acquiredAt
                });

                if (!saveCareers()) {
                    players = previousPlayers;
                    activeCareer.players = players;

                    mission.acquired = previousAcquired;
                    mission.acquiredAt = previousAcquiredAt;
                    activeCareer.transferHistory = previousHistory;
                    return;
                }

                syncOldData();

                closePlayerModal();
                renderPlayers();
                renderTransferMission();
                renderCareerManagement();
                renderHistory();

                alert(
                    `${player.name} をマイクラブに登録しました！\n獲得金額：${formatMoney(transferFee)}`
                );

                return;
            }

            // 通常の選手登録・編集
            if (id) {
                const index = players.findIndex(item => item.id === id);

                if (index !== -1) {
                    players[index] = player;
                }
            } else {
                players.push(player);
            }

            if (!savePlayers()) return;

            closePlayerModal();
        });
    }

    /* ========================================
       14. 選手編集・削除
    ======================================== */

    if (playerList) {
        playerList.addEventListener("click", event => {
            if (isRetired()) return;

            const editButton = event.target.closest("[data-edit-id]");
            const deleteButton = event.target.closest("[data-delete-id]");

            if (editButton) {
                const player = players.find(
                    item => item.id === editButton.dataset.editId
                );

                if (player) openPlayerModal(player);
            }

            if (deleteButton) {
                const id = deleteButton.dataset.deleteId;
                const player = players.find(item => item.id === id);

                if (!player) return;

                if (!confirm(`${player.name} を選手一覧から削除しますか？`)) return;

                const previousPlayers = [...players];

                players = players.filter(item => item.id !== id);

                if (!savePlayers()) {
                    players = previousPlayers;
                    activeCareer.players = players;
                    renderPlayers();
                }
            }
        });
    }

    /* ========================================
       15. 獲得ルーレット
    ======================================== */

    const transferDifficulty = document.getElementById("transfer-difficulty");
    const generateTransferButton = document.getElementById("generate-transfer-button");
    const rerollTransferButton = document.getElementById("reroll-transfer-button");
    const mandatoryCondition = document.getElementById("mandatory-condition");

    const extraConditionElements = [
        document.getElementById("extra-condition-1"),
        document.getElementById("extra-condition-2"),
        document.getElementById("extra-condition-3"),
        document.getElementById("extra-condition-4"),
        document.getElementById("extra-condition-5")
    ];

    const transferChecks = document.querySelectorAll(".transfer-check");

    const transferConditionPool = [
        () => `年齢が${randomNumber(18, 22)}歳以下`,
        () => `年齢が${randomNumber(23, 27)}歳以上`,
        () => `OVRが${randomNumber(70, 82)}以上`,
        () => `OVRが${randomNumber(65, 75)}以下`,
        () => `ポテンシャルが${randomNumber(80, 90)}以上`,
        () => `ポテンシャルが${randomNumber(75, 85)}以下`,
        () => `身長が${randomNumber(180, 195)}cm以上`,
        () => `身長が${randomNumber(165, 178)}cm以下`,
        () => "右足利きの選手",
        () => "左足利きの選手",
        () => "両足利きの選手",
        () => "GKの選手",
        () => "DFの選手",
        () => "MFの選手",
        () => "FWの選手",
        () => "フリーエージェントの選手",
        () => "ヨーロッパ国籍の選手",
        () => "南米国籍の選手",
        () => "アフリカ国籍の選手",
        () => "アジア国籍の選手",
        () => "北中米国籍の選手",
        () => "現在所属しているリーグとは異なるリーグの選手"
    ];

    const mandatoryConditionPool = [
        ...transferConditionPool.slice(0, 11),
        ...transferConditionPool.slice(15)
    ];

    function generateRandomCondition() {
        return randomItem(transferConditionPool)();
    }

    function generateRandomMandatoryCondition() {
        return randomItem(mandatoryConditionPool)();
    }

    function getRequiredCount(difficulty) {
        const ranges = {
            NORMAL: [2, 3],
            HARD: [3, 4],
            EXPERT: [4, 5],
            LEGEND: [5, 5]
        };

        const range = ranges[difficulty] || ranges.HARD;

        return randomNumber(range[0], range[1]);
    }

    function isTransferMissionEligible(mission) {
        if (!mission) return false;

        const completedCount = mission.completed.filter(Boolean).length;

        return completedCount >= mission.requiredCount;
    }

    function updateTransferProgress() {
        const mission = activeCareer?.transferMission;

        if (!mission) {
            setText("required-condition-count", "--");
            setText("completed-condition-count", "0 / 5");

            document.querySelector(".transfer-result-status")?.remove();
            return;
        }

        const completedCount = mission.completed.filter(Boolean).length;
        const eligible = isTransferMissionEligible(mission);

        setText("required-condition-count", `${mission.requiredCount}個`);
        setText("completed-condition-count", `${completedCount} / 5`);

        const progressElement = document.querySelector(".transfer-progress");

        if (!progressElement) return;

        let status = progressElement.querySelector(".transfer-result-status");

        if (!status) {
            status = document.createElement("p");
            status.className = "transfer-result-status";
            progressElement.appendChild(status);
        }

        if (mission.acquired) {
            status.textContent = "このミッションでの獲得は完了しました。次の選手に挑戦できます。";
            status.style.color = "var(--muted)";
        } else if (eligible) {
            status.textContent = "獲得可能！必須条件と追加条件をクリアしました。";
            status.style.color = "var(--green)";
        } else {
            status.textContent = `あと${mission.requiredCount - completedCount}個の追加条件達成が必要です。`;
            status.style.color = "var(--muted)";
        }
    }

    function renderTransferMission() {
        if (!transferScreen) return;

        const mission = activeCareer?.transferMission;

        if (!mission) {
            if (mandatoryCondition) {
                mandatoryCondition.textContent = "まだ抽選されていません";
            }

            extraConditionElements.forEach(element => {
                if (element) element.textContent = "未抽選";
            });

            transferChecks.forEach(check => {
                check.checked = false;
                check.disabled = true;
            });

            if (transferDifficulty) transferDifficulty.value = "HARD";

            if (generateTransferButton) {
                generateTransferButton.textContent = "獲得条件を抽選する →";
                generateTransferButton.disabled = isRetired();
            }

            if (rerollTransferButton) {
                rerollTransferButton.classList.add("hidden");
                rerollTransferButton.disabled = true;
            }

            updateTransferProgress();
            return;
        }

        if (!Array.isArray(mission.completed)) {
            mission.completed = [false, false, false, false, false];
        }

        if (transferDifficulty) {
            transferDifficulty.value = mission.difficulty;
        }

        if (mandatoryCondition) {
            mandatoryCondition.textContent = mission.mandatory;
        }

        extraConditionElements.forEach((element, index) => {
            if (element) {
                element.textContent = mission.extras[index] || "未抽選";
            }
        });

        transferChecks.forEach((check, index) => {
            check.checked = Boolean(mission.completed[index]);
            check.disabled = Boolean(mission.acquired) || isRetired();
        });

        if (generateTransferButton) {
            if (mission.acquired) {
                generateTransferButton.textContent = "次の選手の獲得条件を抽選する →";
                generateTransferButton.disabled = isRetired();
            } else if (isTransferMissionEligible(mission)) {
                generateTransferButton.textContent = "獲得選手を登録する →";
                generateTransferButton.disabled = isRetired();
            } else {
                generateTransferButton.textContent = "獲得条件を抽選する →";
                generateTransferButton.disabled = isRetired();
            }
        }

        if (rerollTransferButton) {
            const canReroll = !mission.acquired && !isRetired();

            rerollTransferButton.classList.toggle("hidden", !canReroll);
            rerollTransferButton.disabled = !canReroll;
        }

        updateTransferProgress();
    }

    function generateTransferMission() {
        if (!activeCareer) {
            alert("先にキャリアを登録してください。");
            return;
        }

        if (isRetired()) {
            alert("引退済みのキャリアでは抽選できません。");
            return;
        }

        const difficulty = transferDifficulty?.value || "HARD";

        const mission = {
            id: createId(),
            difficulty,
            requiredCount: getRequiredCount(difficulty),
            mandatory: generateRandomMandatoryCondition(),
            extras: [],
            completed: [false, false, false, false, false],
            acquired: false,
            createdAt: new Date().toISOString(),
            acquiredAt: null
        };

        for (let i = 0; i < 5; i++) {
            mission.extras.push(generateRandomCondition());
        }

        const previousMission = activeCareer.transferMission;

        activeCareer.transferMission = mission;

        if (!saveCareers()) {
            activeCareer.transferMission = previousMission;
            return;
        }

        renderTransferMission();
    }

    function handleTransferButton() {
        if (!activeCareer) {
            alert("先にキャリアを登録してください。");
            return;
        }

        if (isRetired()) {
            alert("引退済みのキャリアでは抽選できません。");
            return;
        }

        const mission = activeCareer.transferMission;

        if (!mission || mission.acquired) {
            generateTransferMission();
            return;
        }

        if (!isTransferMissionEligible(mission)) {
            alert("必要な追加条件を達成するか、条件を再抽選してください。");
            return;
        }

        if (!confirm(
            `必須条件「${mission.mandatory}」も達成していますか？\n\nOKを押すと選手登録画面が開きます。`
        )) return;

        transferRegistrationMode = true;
        openPlayerModal();

        if (!playerModal || playerModal.classList.contains("hidden")) {
            transferRegistrationMode = false;
        }
    }

    function handleRerollTransferButton() {
        if (!activeCareer) {
            alert("先にキャリアを登録してください。");
            return;
        }

        if (isRetired()) {
            alert("引退済みのキャリアでは再抽選できません。");
            return;
        }

        const mission = activeCareer.transferMission;

        if (!mission || mission.acquired) return;

        if (!confirm(
            "現在の獲得条件をすべて再抽選しますか？\n\n必須条件・追加条件・達成チェックはすべてリセットされます。"
        )) return;

        generateTransferMission();
    }

    if (generateTransferButton) {
        generateTransferButton.addEventListener("click", handleTransferButton);
    }

    if (rerollTransferButton) {
        rerollTransferButton.addEventListener("click", handleRerollTransferButton);
    }

    if (transferDifficulty) {
        transferDifficulty.addEventListener("change", () => {
            const mission = activeCareer?.transferMission;

            if (!mission || mission.acquired) return;

            if (confirm(
                "難易度を変更しました。\n現在の条件も新しい難易度で再抽選しますか？"
            )) {
                generateTransferMission();
            } else {
                transferDifficulty.value = mission.difficulty;
            }
        });
    }

    if (transferScreen) {
        transferScreen.addEventListener("change", event => {
            if (!event.target.classList.contains("transfer-check")) return;
            if (!activeCareer?.transferMission) return;

            if (isRetired()) {
                event.target.checked = false;
                alert("引退済みのキャリアでは変更できません。");
                return;
            }

            const mission = activeCareer.transferMission;

            if (mission.acquired) {
                event.target.checked = false;
                return;
            }

            const index = Array.from(transferChecks).indexOf(event.target);

            if (index === -1) return;

            const previousValue = mission.completed[index];

            mission.completed[index] = event.target.checked;

            if (!saveCareers()) {
                mission.completed[index] = previousValue;
                event.target.checked = previousValue;
                return;
            }

            updateTransferProgress();
        });
    }

    /* ========================================
       16. 放出ルーレット
    ======================================== */

    const releasePeriod = document.getElementById("release-period");
    const releaseCandidates = document.getElementById("release-candidates");
    const optionalReleasePlayers = document.getElementById("optional-release-players");

    const drawReleaseButton = document.getElementById("draw-release-button");
    const confirmReleaseButton = document.getElementById("confirm-release-button");
    const confirmOptionalReleaseButton = document.getElementById("confirm-optional-release-button");

    const optionalReleaseSelected = new Set();

    function getOptionalReleaseLimits() {
        const period = releasePeriod?.value || "summer";

        return period === "summer"
            ? { min: 2, max: 5, name: "夏" }
            : { min: 0, max: 2, name: "冬" };
    }

    function getReleaseData() {
        if (!activeCareer) return null;

        if (!activeCareer.releaseData) {
            activeCareer.releaseData = {};
        }

        const season = activeCareer.season || "2026/27";

        if (!activeCareer.releaseData[season]) {
            activeCareer.releaseData[season] = {};
        }

        ["summer", "winter"].forEach(period => {
            if (!activeCareer.releaseData[season][period]) {
                activeCareer.releaseData[season][period] = {
                    drawn: false,
                    requiredCount: 0,
                    selectedIds: [],
                    rejectedIds: [],
                    refusalUsed: false,
                    finalized: false
                };
            }
        });

        return activeCareer.releaseData[season];
    }

    function getCurrentRelease() {
        const data = getReleaseData();
        if (!data) return null;

        return data[releasePeriod?.value || "summer"];
    }

    function getAvailableReleasePlayers(excludedIds = []) {
        const excluded = new Set(excludedIds.map(String));

        return players.filter(player =>
            !excluded.has(String(player.id))
        );
    }

    /* ========================================
       17. 放出画面表示
    ======================================== */

    function renderReleaseScreen() {
        if (!releaseScreen || !activeCareer) return;

        const period = releasePeriod?.value || "summer";
        const release = getCurrentRelease();

        if (!releaseCandidates) return;

        const isSummer = period === "summer";
        const periodName = isSummer ? "夏" : "冬";
        const rangeText = isSummer ? "1〜4人" : "0〜1人";

        setText("release-period-title", `${periodName}の強制放出`);
        setText("release-period-description", `${rangeText}をランダムに抽選します。`);

        const candidatePlayers = (release?.selectedIds || [])
            .map(id => players.find(player => String(player.id) === String(id)))
            .filter(Boolean);

        if (!release || !release.drawn) {
            releaseCandidates.innerHTML = `
                <div class="empty-history">
                    <div>↗</div>
                    <strong>まだ抽選されていません</strong>
                    <p>抽選ボタンを押して放出対象を決定してください。</p>
                </div>
            `;
        } else if (release.finalized) {
            releaseCandidates.innerHTML = `
                <div class="empty-history">
                    <div>✓</div>
                    <strong>${periodName}の強制放出は完了しています</strong>
                    <p>この移籍期間の強制放出はすでに確定しています。</p>
                </div>
            `;
        } else if (candidatePlayers.length === 0) {
            releaseCandidates.innerHTML = `
                <div class="empty-history">
                    <strong>放出対象はいません</strong>
                    <p>選手がいないため、放出を確定できます。</p>
                </div>
            `;
        } else {
            releaseCandidates.innerHTML = candidatePlayers.map(player => `
                <div class="transfer-condition">
                    <div class="condition-number">放出</div>
                    <div style="flex:1;">
                        <strong>${escapeHTML(player.name)}</strong>
                        <p>
                            ${escapeHTML(player.position || "--")}
                            / OVR ${escapeHTML(player.ovr)}
                            / ${escapeHTML(player.age)}歳
                        </p>
                    </div>
                    <button type="button"
                        class="secondary-button"
                        data-reject-release="${escapeHTML(player.id)}"
                        ${release.refusalUsed ? "disabled" : ""}>
                        拒否して再抽選
                    </button>
                </div>
            `).join("");
        }

        setText(
            "release-draw-count",
            release?.drawn ? `${release.requiredCount}人` : "未抽選"
        );

        setText(
            "release-refusal-status",
            release?.refusalUsed ? "使用済み" : "未使用"
        );

        setText(
            "release-selected-count",
            `${release?.selectedIds?.length || 0}人`
        );

        if (drawReleaseButton) {
            const canDraw = !isRetired() && !release?.drawn;

            drawReleaseButton.disabled = !canDraw;
            drawReleaseButton.classList.toggle("hidden", Boolean(release?.drawn));
        }

        if (confirmReleaseButton) {
            const canConfirm = Boolean(
                release?.drawn &&
                !release.finalized &&
                !isRetired()
            );

            confirmReleaseButton.classList.toggle("hidden", !canConfirm);
            confirmReleaseButton.disabled = !canConfirm;
        }

        renderOptionalReleasePlayers();
    }

    /* ========================================
       18. 強制放出抽選
    ======================================== */

    function drawForcedRelease() {
        if (!activeCareer || isRetired()) {
            alert("このキャリアでは放出抽選できません。");
            return;
        }

        const release = getCurrentRelease();

        if (!release || release.drawn) {
            alert("この移籍期間の強制放出はすでに抽選されています。");
            return;
        }

        const period = releasePeriod?.value || "summer";
        const available = getAvailableReleasePlayers();

        const count = period === "summer"
            ? randomNumber(1, 4)
            : randomNumber(0, 1);

        const shuffled = [...available].sort(() => Math.random() - 0.5);
        const actualCount = Math.min(count, available.length);

        release.requiredCount = actualCount;
        release.selectedIds = shuffled
            .slice(0, actualCount)
            .map(player => player.id);

        release.rejectedIds = [];
        release.refusalUsed = false;
        release.drawn = true;
        release.finalized = false;

        if (!saveCareers()) {
            release.drawn = false;
            release.requiredCount = 0;
            release.selectedIds = [];
            release.rejectedIds = [];
            return;
        }

        renderReleaseScreen();

        if (actualCount === 0) {
            alert("今回の強制放出は0人です。放出確定を押して完了してください。");
        } else {
            alert(`${actualCount}人の放出対象が決まりました。`);
        }
    }

    /* ========================================
       19. 強制放出の拒否・再抽選
    ======================================== */

    function rejectReleasePlayer(playerId) {
        const release = getCurrentRelease();

        if (!release || !release.drawn || release.finalized) return;

        if (release.refusalUsed) {
            alert("この移籍期間の拒否権はすでに使用しています。");
            return;
        }

        if (!release.selectedIds.some(id => String(id) === String(playerId))) {
            return;
        }

        const player = players.find(item => String(item.id) === String(playerId));
        if (!player) return;

        const replacementCandidates = getAvailableReleasePlayers([
            ...release.selectedIds,
            ...release.rejectedIds
        ]);

        if (replacementCandidates.length === 0) {
            alert("入れ替え可能な選手がいません。");
            return;
        }

        if (!confirm(
            `${player.name} を拒否して、別の選手を抽選しますか？\n\n拒否権はこの移籍期間で1回だけ使用できます。`
        )) return;

        const previousSelected = [...release.selectedIds];
        const previousRejected = [...release.rejectedIds];
        const previousRefusal = release.refusalUsed;

        const replacement = randomItem(replacementCandidates);

        release.selectedIds = release.selectedIds.filter(
            id => String(id) !== String(playerId)
        );

        release.rejectedIds.push(playerId);
        release.selectedIds.push(replacement.id);
        release.refusalUsed = true;

        if (!saveCareers()) {
            release.selectedIds = previousSelected;
            release.rejectedIds = previousRejected;
            release.refusalUsed = previousRefusal;
            return;
        }

        renderReleaseScreen();

        alert(
            `${player.name} を候補から外しました。\n代わりに ${replacement.name} が選ばれました。`
        );
    }

    /* ========================================
       放出金額の入力
    ======================================== */

    function collectReleaseFees(selectedPlayers) {
        const fees = {};

        for (const player of selectedPlayers) {
            const input = prompt(
                `${player.name} の放出移籍金を入力してください。\n\n単位：€M\n例：25.5\nフリー移籍の場合は 0 を入力してください。`,
                String(player.transferFee || 0)
            );

            if (input === null) return null;

            const fee = Number(input.trim());

            if (input.trim() === "" || !Number.isFinite(fee) || fee < 0) {
                alert("0以上の有効な金額を入力してください。");
                return null;
            }

            fees[player.id] = fee;
        }

        return fees;
    }

    /* ========================================
       20. 強制放出の確定
    ======================================== */

    function finalizeForcedRelease() {
        const release = getCurrentRelease();

        if (!release || !release.drawn || release.finalized) return;

        if (isRetired()) {
            alert("引退済みのキャリアでは放出できません。");
            return;
        }

        const selectedPlayers = release.selectedIds
            .map(id => players.find(player => String(player.id) === String(id)))
            .filter(Boolean);

        const periodName = releasePeriod?.value === "summer" ? "夏" : "冬";

        if (!confirm(
            `${periodName}の強制放出を確定しますか？\n\n` +
            (selectedPlayers.length
                ? selectedPlayers.map(player => player.name).join("\n")
                : "今回は放出対象が0人です。") +
            `\n\n確定するとマイクラブから選手が外れます。`
        )) return;

        const releaseFees = collectReleaseFees(selectedPlayers);

        if (releaseFees === null) return;

        const previousPlayers = [...players];
        const previousHistory = [...(activeCareer.releaseHistory || [])];

        const previousFinalized = release.finalized;
        const now = new Date().toISOString();

        if (!Array.isArray(activeCareer.releaseHistory)) {
            activeCareer.releaseHistory = [];
        }

        selectedPlayers.forEach(player => {
            activeCareer.releaseHistory.push({
                id: createId(),
                playerId: player.id,
                playerName: player.name,
                position: player.position || "",
                ovr: player.ovr,
                age: player.age,
                transferFee: releaseFees[player.id],
                period: periodName,
                type: "強制放出",
                season: activeCareer.season,
                releasedAt: now
            });
        });

        const selectedIds = new Set(
            selectedPlayers.map(player => String(player.id))
        );

        players = players.filter(
            player => !selectedIds.has(String(player.id))
        );

        activeCareer.players = players;
        release.finalized = true;

        if (!saveCareers()) {
            players = previousPlayers;
            activeCareer.players = previousPlayers;
            release.finalized = previousFinalized;
            activeCareer.releaseHistory = previousHistory;
            return;
        }

        syncOldData();
        renderPlayers();
        renderReleaseScreen();
        renderCareerManagement();
        renderHistory();

        alert(`${selectedPlayers.length}人の強制放出が完了しました。`);
    }

    /* ========================================
       21. 任意放出の選手一覧
    ======================================== */

    function renderOptionalReleasePlayers() {
        if (!optionalReleasePlayers) return;

        const limits = getOptionalReleaseLimits();
        const available = getAvailableReleasePlayers();

        setText(
            "optional-release-limit",
            `${limits.min}〜${limits.max}人`
        );

        for (const id of optionalReleaseSelected) {
            if (!available.some(player => String(player.id) === String(id))) {
                optionalReleaseSelected.delete(id);
            }
        }

        while (optionalReleaseSelected.size > limits.max) {
            const lastId = [...optionalReleaseSelected].pop();
            optionalReleaseSelected.delete(lastId);
        }

        if (available.length === 0) {
            optionalReleasePlayers.innerHTML = `
                <div class="empty-history">
                    <strong>所属選手がいません</strong>
                    <p>任意放出できる選手がいません。</p>
                </div>
            `;
        } else {
            optionalReleasePlayers.innerHTML = available.map(player => `
                <label class="transfer-condition" style="cursor:pointer;">
                    <div class="condition-number">選択</div>

                    <div style="flex:1;">
                        <strong>${escapeHTML(player.name)}</strong>
                        <p>
                            ${escapeHTML(player.position || "--")}
                            / OVR ${escapeHTML(player.ovr)}
                            / ${escapeHTML(player.age)}歳
                        </p>
                    </div>

                    <input
                        type="checkbox"
                        class="optional-release-check"
                        value="${escapeHTML(player.id)}"
                        ${optionalReleaseSelected.has(String(player.id)) ? "checked" : ""}
                        ${isRetired() ? "disabled" : ""}
                    >
                </label>
            `).join("");
        }

        setText(
            "optional-release-count",
            `${optionalReleaseSelected.size}人`
        );

        if (confirmOptionalReleaseButton) {
            const count = optionalReleaseSelected.size;

            confirmOptionalReleaseButton.disabled =
                !activeCareer ||
                isRetired() ||
                count < limits.min ||
                count > limits.max;
        }
    }

    /* ========================================
       22. 任意放出の確定
    ======================================== */

    function finalizeOptionalRelease() {
        if (!activeCareer || isRetired()) {
            alert("このキャリアでは任意放出できません。");
            return;
        }

        const limits = getOptionalReleaseLimits();

        const selectedPlayers = players.filter(player =>
            optionalReleaseSelected.has(String(player.id))
        );

        const count = selectedPlayers.length;

        if (count < limits.min || count > limits.max) {
            alert(
                limits.name === "夏"
                    ? "夏の任意放出は2〜5人を選択してください。"
                    : "冬の任意放出は0〜2人を選択してください。"
            );

            renderOptionalReleasePlayers();
            return;
        }

        const playerNames = count > 0
            ? selectedPlayers.map(player => player.name).join("\n")
            : "今回は任意放出を行いません。";

        if (!confirm(
            `${limits.name}の任意放出を確定しますか？\n\n` +
            `放出人数：${count}人\n\n` +
            `${playerNames}\n\n` +
            `確定するとマイクラブから選手が外れます。`
        )) return;

        const releaseFees = collectReleaseFees(selectedPlayers);

        if (releaseFees === null) return;

        const previousPlayers = [...players];
        const previousHistory = [...(activeCareer.releaseHistory || [])];

        const now = new Date().toISOString();

        if (!Array.isArray(activeCareer.releaseHistory)) {
            activeCareer.releaseHistory = [];
        }

        selectedPlayers.forEach(player => {
            activeCareer.releaseHistory.push({
                id: createId(),
                playerId: player.id,
                playerName: player.name,
                position: player.position || "",
                ovr: player.ovr,
                age: player.age,
                transferFee: releaseFees[player.id],
                period: limits.name,
                type: "任意放出",
                season: activeCareer.season,
                releasedAt: now
            });
        });

        const selectedIds = new Set(
            selectedPlayers.map(player => String(player.id))
        );

        players = players.filter(
            player => !selectedIds.has(String(player.id))
        );

        activeCareer.players = players;

        if (!saveCareers()) {
            players = previousPlayers;
            activeCareer.players = previousPlayers;
            activeCareer.releaseHistory = previousHistory;
            return;
        }

        optionalReleaseSelected.clear();

        syncOldData();
        renderPlayers();
        renderReleaseScreen();
        renderCareerManagement();
        renderHistory();

        alert(`${count}人の任意放出が完了しました。`);
    }

    /* ========================================
       23. 放出画面のイベント
    ======================================== */

    if (releasePeriod) {
        releasePeriod.addEventListener("change", () => {
            optionalReleaseSelected.clear();
            renderReleaseScreen();
        });
    }

    if (drawReleaseButton) {
        drawReleaseButton.addEventListener("click", drawForcedRelease);
    }

    if (confirmReleaseButton) {
        confirmReleaseButton.addEventListener("click", finalizeForcedRelease);
    }

    if (confirmOptionalReleaseButton) {
        confirmOptionalReleaseButton.addEventListener(
            "click",
            finalizeOptionalRelease
        );
    }

    if (releaseCandidates) {
        releaseCandidates.addEventListener("click", event => {
            const button = event.target.closest("[data-reject-release]");
            if (!button) return;

            rejectReleasePlayer(button.dataset.rejectRelease);
        });
    }

    if (optionalReleasePlayers) {
        optionalReleasePlayers.addEventListener("change", event => {
            if (!event.target.classList.contains("optional-release-check")) {
                return;
            }

            if (isRetired()) {
                event.target.checked = false;
                return;
            }

            const id = String(event.target.value);
            const limits = getOptionalReleaseLimits();

            if (event.target.checked) {
                if (optionalReleaseSelected.size >= limits.max) {
                    event.target.checked = false;

                    alert(
                        `${limits.name}の任意放出は最大${limits.max}人までです。`
                    );

                    return;
                }

                optionalReleaseSelected.add(id);
            } else {
                optionalReleaseSelected.delete(id);
            }

            renderOptionalReleasePlayers();
        });
    }


    /* ========================================
       24. ミッション機能・大量ランダム生成版
    ======================================== */

    const missionType = document.getElementById("mission-type");
    const missionDifficulty = document.getElementById("mission-difficulty");
    const generateMissionButton = document.getElementById("generate-mission-button");

    const activeMissionsList = document.getElementById("active-missions-list");
    const missionHistoryList = document.getElementById("mission-history-list");

    const MISSION_TYPES = {
        acquisition: "選手獲得",
        release: "選手放出",
        development: "選手育成",
        league: "リーグ成績",
        squad: "チーム強化",
        finance: "財政・経営"
    };

    const MISSION_DIFFICULTIES = {
        NORMAL: "NORMAL",
        HARD: "HARD",
        EXPERT: "EXPERT",
        LEGEND: "LEGEND"
    };

    // 既存HTMLの選択肢を6ジャンルに拡張
    if (missionType) {
        const currentValue = missionType.value;

        missionType.innerHTML = Object.entries(MISSION_TYPES)
            .map(([value, label]) => `
                <option value="${value}">${label}</option>
            `)
            .join("");

        missionType.value = MISSION_TYPES[currentValue]
            ? currentValue
            : "acquisition";
    }

    if (missionDifficulty) {
        const currentValue = missionDifficulty.value;

        missionDifficulty.innerHTML = Object.keys(MISSION_DIFFICULTIES)
            .map(value => `
                <option value="${value}">${value}</option>
            `)
            .join("");

        missionDifficulty.value = MISSION_DIFFICULTIES[currentValue]
            ? currentValue
            : "HARD";
    }

    /*
       過去に出題した条件を保存する。
       再抽選した条件も履歴に残すため、
       一度出た条件は原則として二度と出さない。
    */

    function getMissionKey(type, condition) {
        return `${type}::${String(condition).trim()}`;
    }

    function initializeMissionData() {
        if (!activeCareer) return;

        if (!Array.isArray(activeCareer.missions)) {
            activeCareer.missions = [];
        }

        if (!Array.isArray(activeCareer.missionHistory)) {
            activeCareer.missionHistory = [];
        }

        if (!Array.isArray(activeCareer.missionRewards)) {
            activeCareer.missionRewards = [];
        }

        if (!Array.isArray(activeCareer.missionSeen)) {
            activeCareer.missionSeen = [];
        }

        // 過去のデータも重複防止リストに取り込む
        const oldConditions = [
            ...activeCareer.missions,
            ...activeCareer.missionHistory
        ];

        oldConditions.forEach(item => {
            if (!item.type || !item.condition) return;

            const key = getMissionKey(item.type, item.condition);

            if (!activeCareer.missionSeen.includes(key)) {
                activeCareer.missionSeen.push(key);
            }
        });
    }

    /*
       難易度ごとの条件数値
    */

    const missionDifficultySettings = {
        NORMAL: {
            ovr: [65, 75, 80],
            potential: [75, 80, 85],
            age: [20, 23, 25, 30],
            count: [1, 2],
            average: [65, 70, 75],
            money: [10, 20, 30, 50],
            rank: [5, 8, 10]
        },

        HARD: {
            ovr: [75, 80, 85, 88],
            potential: [80, 85, 90],
            age: [19, 21, 23, 28, 30],
            count: [2, 3],
            average: [72, 76, 80],
            money: [30, 50, 75, 100],
            rank: [3, 5, 7]
        },

        EXPERT: {
            ovr: [80, 85, 88, 90],
            potential: [88, 90, 93, 95],
            age: [18, 20, 22, 25, 30],
            count: [2, 3, 4],
            average: [78, 82, 85],
            money: [75, 100, 150, 200],
            rank: [1, 2, 3, 4]
        },

        LEGEND: {
            ovr: [85, 88, 90, 92, 95],
            potential: [90, 93, 95, 98],
            age: [18, 19, 20, 21, 23, 30],
            count: [3, 4, 5],
            average: [83, 86, 88, 90],
            money: [100, 150, 200, 300, 500],
            rank: [1, 2]
        }
    };

    /*
       ミッション候補を大量生成する。
       数値・人数・条件の組み合わせによって
       数千通りの異なる条件を作る。
    */

    function buildMissionPool(type, difficulty) {
        const settings =
            missionDifficultySettings[difficulty] ||
            missionDifficultySettings.HARD;

        const conditions = new Set();

        const add = condition => {
            conditions.add(condition);
        };

        const positions = ["GK", "DF", "MF", "FW"];
        const nationalities = [
            "ヨーロッパ国籍",
            "南米国籍",
            "アフリカ国籍",
            "アジア国籍",
            "北中米国籍"
        ];

        const ageValues = settings.age;
        const ovrValues = settings.ovr;
        const potentialValues = settings.potential;
        const counts = settings.count;

        /* ------------------------------
           選手獲得
        ------------------------------ */

        if (type === "acquisition") {
            ovrValues.forEach(ovr => {
                add(`OVR ${ovr}以上の選手を1人獲得する`);

                counts.forEach(count => {
                    add(`OVR ${ovr}以上の選手を${count}人獲得する`);
                });

                positions.forEach(position => {
                    add(`${position}でOVR ${ovr}以上の選手を獲得する`);
                });
            });

            ageValues.forEach(age => {
                add(`${age}歳以下の選手を1人獲得する`);
                add(`${age}歳以上の選手を1人獲得する`);

                positions.forEach(position => {
                    add(`${age}歳以下の${position}を獲得する`);
                });

                ovrValues.forEach(ovr => {
                    add(`${age}歳以下かつOVR ${ovr}以上の選手を獲得する`);
                });
            });

            potentialValues.forEach(potential => {
                add(`ポテンシャル${potential}以上の選手を獲得する`);

                positions.forEach(position => {
                    add(`ポテンシャル${potential}以上の${position}を獲得する`);
                });

                counts.forEach(count => {
                    add(`ポテンシャル${potential}以上の選手を${count}人獲得する`);
                });
            });

            nationalities.forEach(nationality => {
                add(`${nationality}の選手を獲得する`);

                positions.forEach(position => {
                    add(`${nationality}の${position}を獲得する`);
                });
            });

            positions.forEach(position => {
                add(`${position}の選手を${randomNumber(1, 3)}人獲得する`);
            });

            [
                "フリーエージェントの選手を獲得する",
                "移籍金を支払って選手を獲得する",
                "23歳以下の若手選手を獲得する",
                "28歳以上のベテラン選手を獲得する",
                "ポテンシャルが現在OVRより15以上高い選手を獲得する",
                "現在の所属リーグ以外から選手を獲得する",
                "現在の所属国以外の国籍を持つ選手を獲得する",
                "身長185cm以上の選手を獲得する",
                "左足利きの選手を獲得する",
                "右足利きの選手を獲得する"
            ].forEach(add);
        }

        /* ------------------------------
           選手放出
        ------------------------------ */

        if (type === "release") {
            ovrValues.forEach(ovr => {
                add(`OVR ${ovr}以上の選手を1人放出する`);

                counts.forEach(count => {
                    add(`OVR ${ovr}以上の選手を${count}人放出する`);
                });

                positions.forEach(position => {
                    add(`OVR ${ovr}以上の${position}を放出する`);
                });
            });

            ageValues.forEach(age => {
                add(`${age}歳以上の選手を放出する`);
                add(`${age}歳以下の選手を放出する`);

                positions.forEach(position => {
                    add(`${age}歳以上の${position}を放出する`);
                });
            });

            potentialValues.forEach(potential => {
                add(`ポテンシャル${potential}以下の選手を放出する`);
                add(`ポテンシャル${potential}以上の選手を放出する`);
            });

            counts.forEach(count => {
                add(`選手を合計${count}人放出する`);

                positions.forEach(position => {
                    add(`${position}を${count}人放出する`);
                });
            });

            [
                "チームで最もOVRが高い選手を放出する",
                "チームで最も年齢が高い選手を放出する",
                "チームで最も年齢が低い選手を放出する",
                "チームで最もポテンシャルが低い選手を放出する",
                "ポテンシャルが現在OVRより15以上低い選手を放出する",
                "身長180cm未満の選手を放出する",
                "身長190cm以上の選手を放出する",
                "左足利きの選手を放出する",
                "右足利きの選手を放出する",
                "30歳以上のベテラン選手を2人放出する",
                "23歳以下の若手選手を2人放出する"
            ].forEach(add);
        }

        /* ------------------------------
           選手育成
        ------------------------------ */

        if (type === "development") {
            ovrValues.forEach(ovr => {
                add(`所属選手1人のOVRを${ovr}以上に育成する`);

                counts.forEach(count => {
                    add(`${count}人の選手をOVR ${ovr}以上に育成する`);
                });
            });

            potentialValues.forEach(potential => {
                add(`ポテンシャル${potential}以上の選手を育成する`);
            });

            ageValues.forEach(age => {
                add(`${age}歳以下の選手をOVR ${randomItem(ovrValues)}以上に育成する`);
            });

            [
                "所属選手1人のOVRを3以上成長させる",
                "所属選手1人のOVRを5以上成長させる",
                "所属選手1人のOVRを10以上成長させる",
                "若手選手を3人育成する",
                "若手選手を5人育成する",
                "23歳以下の選手をチームの主力に育てる",
                "20歳以下の選手をチームの主力に育てる",
                "ポテンシャルに到達した選手を1人作る",
                "チーム内でOVR 80以上の選手を3人作る",
                "チーム内でOVR 85以上の選手を2人作る",
                "チーム内でOVR 90以上の選手を1人作る"
            ].forEach(add);
        }

        /* ------------------------------
           リーグ成績
        ------------------------------ */

        if (type === "league") {
            settings.rank.forEach(rank => {
                add(`リーグ${rank}位以内でシーズンを終える`);
            });

            [
                "リーグ優勝を達成する",
                "リーグ準優勝を達成する",
                "リーグのトップ4に入る",
                "リーグのトップ6に入る",
                "シーズンを通して勝ち越す",
                "リーグ戦で10勝以上する",
                "リーグ戦で15勝以上する",
                "リーグ戦で20勝以上する",
                "リーグ戦で5連勝以上を達成する",
                "リーグ戦で7連勝以上を達成する",
                "リーグ戦で10連勝以上を達成する",
                "リーグ戦で5試合連続無敗を達成する",
                "リーグ戦で10試合連続無敗を達成する",
                "リーグ戦で5試合連続クリーンシートを達成する",
                "リーグ戦でシーズン中の失点を最少クラスに抑える",
                "リーグ戦で得点数を上位3位以内にする",
                "リーグ戦で失点数を上位3位以内に抑える",
                "ホームゲームで勝ち越す",
                "アウェイゲームで勝ち越す",
                "シーズン終了時に勝ち点60以上を獲得する",
                "シーズン終了時に勝ち点70以上を獲得する",
                "シーズン終了時に勝ち点80以上を獲得する"
            ].forEach(add);
        }

        /* ------------------------------
           チーム強化
        ------------------------------ */

        if (type === "squad") {
            settings.average.forEach(average => {
                add(`チーム平均OVRを${average}以上にする`);
            });

            counts.forEach(count => {
                add(`所属選手を${count + 15}人以上にする`);
                add(`OVR 80以上の選手を${count + 1}人以上揃える`);
                add(`OVR 85以上の選手を${count}人以上揃える`);
                add(`23歳以下の選手を${count + 2}人以上揃える`);
                add(`30歳以上の選手を${count}人以下にする`);
            });

            ovrValues.forEach(ovr => {
                add(`全ポジションにOVR ${ovr}以上の選手を配置する`);
                add(`控え選手にOVR ${ovr}以上の選手を揃える`);
            });

            [
                "GKを2人以上登録する",
                "DFを5人以上登録する",
                "MFを5人以上登録する",
                "FWを3人以上登録する",
                "全ポジションに控え選手を用意する",
                "23歳以下の選手をチームの半数以上にする",
                "チーム平均年齢を25歳以下にする",
                "チーム平均年齢を27歳以下にする",
                "チーム平均年齢を30歳以上にする",
                "OVR 80以上の選手を5人揃える",
                "OVR 85以上の選手を5人揃える",
                "OVR 90以上の選手を3人揃える",
                "全ポジションにOVR 80以上の選手を揃える",
                "スタメン11人の平均OVRを80以上にする",
                "スタメン11人の平均OVRを85以上にする",
                "若手とベテランの両方をチームに所属させる",
                "異なる国籍の選手を10人以上揃える"
            ].forEach(add);
        }

        /* ------------------------------
           財政・経営
        ------------------------------ */

        if (type === "finance") {
            settings.money.forEach(money => {
                add(`選手売却で合計€${money}M以上を獲得する`);
                add(`移籍金収支を€${money}M以上のプラスにする`);
                add(`移籍金支出を€${money}M以内に抑える`);
                add(`選手獲得に€${money}M以上を使用する`);
            });

            [
                "移籍金収支をプラスでシーズン終了する",
                "選手売却額を選手獲得額より多くする",
                "フリー移籍で選手を2人獲得する",
                "フリー移籍で選手を3人獲得する",
                "移籍金を使わずにチームを補強する",
                "選手を3人以上売却して収支をプラスにする",
                "選手を5人以上売却して収支をプラスにする",
                "獲得した選手の合計移籍金を売却額以内にする",
                "移籍金を使わずに若手選手を獲得する",
                "高額な選手を売却して若手選手を獲得する",
                "選手売却で得た金額だけで補強する",
                "移籍金収支を€50M以上のプラスにする",
                "移籍金収支を€100M以上のプラスにする",
                "移籍金収支を€200M以上のプラスにする",
                "1人の選手に€100M以上を使わずに補強する",
                "獲得選手の平均年齢を23歳以下にする",
                "売却選手の合計OVRを獲得選手の合計OVR以下にする"
            ].forEach(add);
        }

        return [...conditions];
    }

    function getAllMissionCandidates(type, difficulty) {
        return buildMissionPool(type, difficulty);
    }

    function getNextSeason(season) {
        const match = String(season || "").match(/^(\d{4})\/(\d{2,4})$/);

        if (!match) return season;

        const nextYear = Number(match[1]) + 1;

        return `${nextYear}/${String(nextYear + 1).slice(-2)}`;
    }

    function getMissionRewardCount() {
        if (!activeCareer) return 0;

        return activeCareer.missionRewards.filter(reward =>
            !reward.used &&
            reward.season === activeCareer.season
        ).length;
    }

    function getMissionTypeLabel(type) {
        return MISSION_TYPES[type] || "その他";
    }

    function getMissionTypeClass(type) {
        const classes = {
            acquisition: "history-acquisition",
            release: "history-forced",
            development: "history-optional",
            league: "history-acquisition",
            squad: "history-optional",
            finance: "history-forced"
        };

        return classes[type] || "";
    }

    /*
       未使用条件だけを抽選対象にする。
    */

    function getUnusedMissionCandidates(type, difficulty, currentMissionId = null) {
        initializeMissionData();

        const pool = getAllMissionCandidates(type, difficulty);

        const seen = new Set(activeCareer.missionSeen);

        // 現在挑戦中のミッションも重複対象に含める
        activeCareer.missions.forEach(mission => {
            if (mission.id === currentMissionId) return;

            seen.add(getMissionKey(mission.type, mission.condition));
        });

        return pool.filter(condition =>
            !seen.has(getMissionKey(type, condition))
        );
    }

    function rememberMissionCondition(type, condition) {
        initializeMissionData();

        const key = getMissionKey(type, condition);

        if (!activeCareer.missionSeen.includes(key)) {
            activeCareer.missionSeen.push(key);
        }
    }

    /* ------------------------------
       ミッション表示
    ------------------------------ */

    function renderChallenges() {
        if (!activeCareer) {
            if (activeMissionsList) {
                activeMissionsList.innerHTML = `
                    <div class="empty-history">
                        <strong>キャリアが登録されていません</strong>
                        <p>先にクラブを登録してください。</p>
                    </div>
                `;
            }

            if (missionHistoryList) {
                missionHistoryList.innerHTML = "";
            }

            setText("active-mission-count", "0件");
            setText("mission-history-count", "0件");
            return;
        }

        initializeMissionData();

        const missions = activeCareer.missions;
        const history = activeCareer.missionHistory;

        setText("active-mission-count", `${missions.length}件`);
        setText("mission-history-count", `${history.length}件`);

        const rewardBanner = document.querySelector(".mission-reward-banner");

        if (rewardBanner) {
            let rewardStatus = rewardBanner.querySelector(".mission-reward-status");

            if (!rewardStatus) {
                rewardStatus = document.createElement("p");
                rewardStatus.className = "mission-reward-status";
                rewardBanner.appendChild(rewardStatus);
            }

            const rewardCount = getMissionRewardCount();

            rewardStatus.textContent = rewardCount > 0
                ? `現在使用可能な特別獲得権：${rewardCount}回`
                : "現在使用可能な特別獲得権はありません。";
        }

        if (activeMissionsList) {
            if (missions.length === 0) {
                activeMissionsList.innerHTML = `
                    <div class="empty-history">
                        <div>◇</div>
                        <strong>挑戦中のミッションはありません</strong>
                        <p>新しいミッションを抽選して挑戦しよう。</p>
                    </div>
                `;
            } else {
                activeMissionsList.innerHTML = missions.map(mission => `
                    <article class="mission-card">
                        <div class="mission-card-top">
                            <span class="history-type ${getMissionTypeClass(mission.type)}">
                                ${escapeHTML(getMissionTypeLabel(mission.type))}
                            </span>

                            <span class="history-season">
                                ${escapeHTML(mission.difficulty)}
                            </span>
                        </div>

                        <div class="mission-card-body">
                            <h3>${escapeHTML(mission.condition)}</h3>
                            <p>${escapeHTML(mission.season)} SEASON</p>
                        </div>

                        <div class="mission-card-actions">
                            <button
                                type="button"
                                class="primary-button"
                                data-mission-complete="${escapeHTML(mission.id)}"
                                ${isRetired() ? "disabled" : ""}>
                                達成
                            </button>

                            <button
                                type="button"
                                class="secondary-button"
                                data-mission-fail="${escapeHTML(mission.id)}"
                                ${isRetired() ? "disabled" : ""}>
                                失敗
                            </button>

                            <button
                                type="button"
                                class="secondary-button"
                                data-mission-reroll="${escapeHTML(mission.id)}"
                                ${isRetired() ? "disabled" : ""}>
                                再抽選
                            </button>
                        </div>
                    </article>
                `).join("");
            }
        }

        if (missionHistoryList) {
            if (history.length === 0) {
                missionHistoryList.innerHTML = `
                    <div class="empty-history">
                        <div>≡</div>
                        <strong>ミッション履歴はありません</strong>
                        <p>達成・失敗したミッションがここに記録されます。</p>
                    </div>
                `;
            } else {
                missionHistoryList.innerHTML = [...history].reverse().map(item => `
                    <article class="mission-card mission-history-card">
                        <div class="mission-card-top">
                            <span class="history-type ${item.result === "達成"
                        ? "history-acquisition"
                        : "history-forced"
                    }">
                                ${escapeHTML(item.result)}
                            </span>

                            <span class="history-season">
                                ${escapeHTML(item.difficulty)}
                            </span>
                        </div>

                        <div class="mission-card-body">
                            <h3>${escapeHTML(item.condition)}</h3>
                            <p>
                                ${escapeHTML(item.season)} SEASON
                                / ${escapeHTML(getMissionTypeLabel(item.type))}
                            </p>

                            ${item.penaltyPlayer ? `
                                <p>強制放出：${escapeHTML(item.penaltyPlayer)}</p>
                                <p>売却金額：${formatMoney(item.transferFee)}</p>
                            ` : ""}
                        </div>
                    </article>
                `).join("");
            }
        }

        if (generateMissionButton) {
            generateMissionButton.disabled = isRetired();
        }
    }

    /* ------------------------------
       新規ミッション抽選
    ------------------------------ */

    function generateMission() {
        if (!activeCareer) {
            alert("先にキャリアを登録してください。");
            return;
        }

        if (isRetired()) {
            alert("引退済みのキャリアではミッションを作成できません。");
            return;
        }

        initializeMissionData();

        const type = missionType?.value || "acquisition";
        const difficulty = missionDifficulty?.value || "HARD";

        if (!MISSION_TYPES[type]) {
            alert("ミッションのジャンルを選択してください。");
            return;
        }

        const candidates = getUnusedMissionCandidates(type, difficulty);

        if (candidates.length === 0) {
            alert(
                "このジャンル・難易度の未出題ミッションがなくなりました。\n\n" +
                "ほかの難易度やジャンルを選択してください。\n" +
                "過去のミッションは重複防止のため再出題しません。"
            );
            return;
        }

        const condition = randomItem(candidates);

        const mission = {
            id: createId(),
            type,
            difficulty,
            condition,
            season: activeCareer.season,
            createdAt: new Date().toISOString()
        };

        const previousMissions = [...activeCareer.missions];
        const previousSeen = [...activeCareer.missionSeen];

        activeCareer.missions.push(mission);
        rememberMissionCondition(type, condition);

        if (!saveCareers()) {
            activeCareer.missions = previousMissions;
            activeCareer.missionSeen = previousSeen;
            return;
        }

        renderChallenges();
    }

    /* ------------------------------
       ミッション達成・失敗
    ------------------------------ */

    function finishMission(missionId, result) {
        if (!activeCareer || isRetired()) {
            alert("このキャリアではミッションを処理できません。");
            return;
        }

        initializeMissionData();

        const missionIndex = activeCareer.missions.findIndex(
            item => item.id === missionId
        );

        if (missionIndex === -1) return;

        const mission = activeCareer.missions[missionIndex];

        /* ------------------------------
           達成処理
        ------------------------------ */

        if (result === "達成") {
            if (!confirm(
                `ミッションを達成として記録しますか？\n\n` +
                `${mission.condition}\n\n` +
                `報酬：次のシーズンに選手1人を完全自由に獲得できます。`
            )) return;

            const reward = {
                id: createId(),
                season: getNextSeason(activeCareer.season),
                used: false,
                missionId: mission.id,
                createdAt: new Date().toISOString()
            };

            const historyItem = {
                ...mission,
                result: "達成",
                completedAt: new Date().toISOString()
            };

            const previousMissions = [...activeCareer.missions];
            const previousHistory = [...activeCareer.missionHistory];
            const previousRewards = [...activeCareer.missionRewards];

            activeCareer.missions.splice(missionIndex, 1);
            activeCareer.missionHistory.push(historyItem);
            activeCareer.missionRewards.push(reward);

            if (!saveCareers()) {
                activeCareer.missions = previousMissions;
                activeCareer.missionHistory = previousHistory;
                activeCareer.missionRewards = previousRewards;
                return;
            }

            renderChallenges();

            alert(
                `ミッション達成！\n\n` +
                `${reward.season}シーズンに使用できる特別獲得権を獲得しました。`
            );

            return;
        }

        /* ------------------------------
           失敗処理
        ------------------------------ */

        if (result === "失敗") {
            if (players.length === 0) {
                alert("所属選手がいないため、失敗ペナルティを実行できません。");
                return;
            }

            const penaltyPlayer = randomItem(players);

            if (!confirm(
                `ミッション失敗として処理します。\n\n` +
                `ペナルティ対象：${penaltyPlayer.name}\n\n` +
                `この選手は拒否権なしで強制放出されます。`
            )) return;

            const input = prompt(
                `${penaltyPlayer.name} の売却金額を入力してください。\n\n` +
                `単位：€M\n例：25.5\nフリー移籍の場合は0を入力してください。`,
                String(penaltyPlayer.transferFee || 0)
            );

            if (input === null) return;

            const fee = Number(input.trim());

            if (
                input.trim() === "" ||
                !Number.isFinite(fee) ||
                fee < 0
            ) {
                alert("0以上の有効な売却金額を入力してください。");
                return;
            }

            const previousPlayers = [...players];
            const previousMissions = [...activeCareer.missions];
            const previousHistory = [...activeCareer.missionHistory];
            const previousReleaseHistory = [...activeCareer.releaseHistory];

            const now = new Date().toISOString();

            players = players.filter(
                player => String(player.id) !== String(penaltyPlayer.id)
            );

            activeCareer.players = players;

            activeCareer.missions.splice(missionIndex, 1);

            activeCareer.missionHistory.push({
                ...mission,
                result: "失敗",
                penaltyPlayer: penaltyPlayer.name,
                transferFee: fee,
                completedAt: now
            });

            activeCareer.releaseHistory.push({
                id: createId(),
                playerId: penaltyPlayer.id,
                playerName: penaltyPlayer.name,
                position: penaltyPlayer.position || "",
                ovr: penaltyPlayer.ovr,
                age: penaltyPlayer.age,
                transferFee: fee,
                period: "ミッション",
                type: "ミッション強制放出",
                season: activeCareer.season,
                releasedAt: now,
                source: "mission"
            });

            if (!saveCareers()) {
                players = previousPlayers;
                activeCareer.players = previousPlayers;
                activeCareer.missions = previousMissions;
                activeCareer.missionHistory = previousHistory;
                activeCareer.releaseHistory = previousReleaseHistory;
                return;
            }

            syncOldData();
            renderPlayers();
            renderHistory();
            renderCareerManagement();
            renderChallenges();

            alert(
                `ミッション失敗。\n\n` +
                `${penaltyPlayer.name} を強制放出しました。\n` +
                `売却金額：${formatMoney(fee)}`
            );
        }
    }

    /* ------------------------------
       ミッション再抽選
    ------------------------------ */

    function rerollMission(missionId) {
        if (!activeCareer || isRetired()) {
            alert("このキャリアでは再抽選できません。");
            return;
        }

        initializeMissionData();

        const mission = activeCareer.missions.find(
            item => item.id === missionId
        );

        if (!mission) return;

        if (!confirm(
            `このミッションを再抽選しますか？\n\n` +
            `現在の条件：${mission.condition}\n\n` +
            `再抽選前の条件は、今後出題されなくなります。`
        )) return;

        const candidates = getUnusedMissionCandidates(
            mission.type,
            mission.difficulty,
            mission.id
        );

        if (candidates.length === 0) {
            alert(
                "このジャンル・難易度の未出題ミッションがありません。\n" +
                "ほかのジャンルや難易度を選択してください。"
            );
            return;
        }

        const previousCondition = mission.condition;
        const previousSeen = [...activeCareer.missionSeen];

        const nextCondition = randomItem(candidates);

        // 再抽選前の条件も既出として保存
        rememberMissionCondition(mission.type, previousCondition);

        mission.condition = nextCondition;

        // 新しい条件も既出として保存
        rememberMissionCondition(mission.type, nextCondition);

        if (!saveCareers()) {
            mission.condition = previousCondition;
            activeCareer.missionSeen = previousSeen;
            return;
        }

        renderChallenges();
    }

    /* ------------------------------
       ミッション画面イベント
    ------------------------------ */

    if (generateMissionButton) {
        generateMissionButton.addEventListener("click", generateMission);
    }

    if (activeMissionsList) {
        activeMissionsList.addEventListener("click", event => {
            const completeButton = event.target.closest("[data-mission-complete]");
            const failButton = event.target.closest("[data-mission-fail]");
            const rerollButton = event.target.closest("[data-mission-reroll]");

            if (completeButton) {
                finishMission(
                    completeButton.dataset.missionComplete,
                    "達成"
                );
            }

            if (failButton) {
                finishMission(
                    failButton.dataset.missionFail,
                    "失敗"
                );
            }

            if (rerollButton) {
                rerollMission(rerollButton.dataset.missionReroll);
            }
        });
    }

    /* ========================================
       25. 初期表示
    ======================================== */

    displayClub();
    renderPlayers();
    renderCareerManagement();
    updateCareerStatus();
    renderHistory();
    renderDashboardRecentHistory();
    renderChallenges();

    if (activeCareer) {
        showScreen("dashboard");
    } else {
        showScreen("setup");
    }

    /* ========================================
       シーズン成績
    ======================================== */

    // キャリアごとにシーズン成績を保存
    function loadSeasonStats() {
        if (!activeCareer) return [];

        if (!Array.isArray(activeCareer.seasonStats)) {
            // 旧データがあれば現在のキャリアへ移行
            const oldData = loadData("careerModeLab_seasonStats", []);
            activeCareer.seasonStats = Array.isArray(oldData) ? oldData : [];
            saveCareers();
            localStorage.removeItem("careerModeLab_seasonStats");
        }

        return activeCareer.seasonStats;
    }

    function saveSeasonStats(data) {
        if (!activeCareer) return;

        activeCareer.seasonStats = data;
        saveCareers();
    }

    function renderSeasonStats() {
        const container = document.getElementById("season-stats-content");
        if (!container) return;

        if (!activeCareer) {
            container.innerHTML = `
            <div class="empty-history">
                <strong>キャリアが選択されていません</strong>
                <p>先にキャリアを作成してください。</p>
            </div>
        `;
            return;
        }

        const seasons = loadSeasonStats();

        if (seasons.length === 0) {
            container.innerHTML = `
            <div class="empty-history">
                <strong>シーズン成績はまだありません</strong>
                <p>シーズン終了後に成績を登録しましょう。</p>
                <button class="primary-btn" id="add-season-stats-btn">
                    ＋ シーズン成績を登録
                </button>
            </div>
        `;

            document.getElementById("add-season-stats-btn")
                ?.addEventListener("click", openSeasonStatsForm);
            return;
        }
        // 歴代MVPの受賞履歴を集計
        const mvpRecords = seasons
            .filter(season => season.mvpPlayerName)
            .map(season => ({
                name: season.mvpPlayerName,
                playerId: season.mvpPlayerId || null,
                season: season.name,
                comment: season.mvpComment || ""
            }));

        // 選手ごとの受賞回数を集計
        const mvpCounts = {};

        mvpRecords.forEach(record => {
            const key = record.playerId
                ? `id-${record.playerId}`
                : `name-${record.name}`;

            mvpCounts[key] = (mvpCounts[key] || 0) + 1;
        });
        container.innerHTML = `
            <div class="season-mvp-history">
            <div class="season-mvp-history-header">
                <span>🏆</span>
                <h3>歴代シーズンMVP</h3>
            </div>

            ${mvpRecords.length === 0
                ? `<p class="empty-history">まだMVP受賞者はいません。</p>`
                : `
                    <div class="season-mvp-history-list">
                        ${mvpRecords.slice().reverse().map(record => {
                    const key = record.playerId
                        ? `id-${record.playerId}`
                        : `name-${record.name}`;

                    return `
                                <div class="season-mvp-history-item">
                                    <div>
                                        <span class="season-mvp-history-season">
                                            ${escapeHTML(record.season)}
                                        </span>
                                        <strong>${escapeHTML(record.name)}</strong>
                                        <p>${escapeHTML(record.comment || "選出理由なし")}</p>
                                    </div>
                                    <span class="season-mvp-count">
                                        ${mvpCounts[key]}回受賞
                                    </span>
                                </div>
                            `;
                }).join("")}
                    </div>
                `
            }
        </div>
        <div class="season-stats-header">
            <h3>保存済みシーズン</h3>
            <button class="primary-btn" id="add-season-stats-btn">
                ＋ 成績を登録
            </button>
        </div>

        <div class="season-stats-list">
            ${seasons.map((season, index) => `
                <div class="season-card">
                    <h3>${escapeHTML(season.name)}</h3>
                    <p>試合数：${Number(season.matches) || 0}試合</p>
                    <p>成績：
                        ${Number(season.wins) || 0}勝
                        ${Number(season.draws) || 0}分
                        ${Number(season.losses) || 0}敗
                    </p>
                    <p>得点：${Number(season.goalsFor) || 0}
                        ／ 失点：${Number(season.goalsAgainst) || 0}
                    </p>
                    <p>リーグ順位：${season.position || "未入力"}位</p>
                    <button class="secondary-btn" data-season-index="${index}">
                        詳細を見る
                    </button>
                    <button class="danger-btn" data-delete-season="${index}">
                        削除
                    </button>
                </div>
            `).join("")}
        </div>
    `;

        document.getElementById("add-season-stats-btn")
            ?.addEventListener("click", openSeasonStatsForm);

        container.querySelectorAll("[data-season-index]")
            .forEach(button => {
                button.addEventListener("click", () => {
                    showSeasonStatsDetail(Number(button.dataset.seasonIndex));
                });
            });

        container.querySelectorAll("[data-delete-season]")
            .forEach(button => {
                button.addEventListener("click", () => {
                    deleteSeasonStats(Number(button.dataset.deleteSeason));
                });
            });
    }


    function openSeasonStatsForm() {
        const container = document.getElementById("season-stats-content");
        if (!container) return;

        container.innerHTML = `
        <div class="season-stats-form">
            <h3>シーズン成績を登録</h3>

            <label>シーズン名</label>
            <input id="season-name" placeholder="例：2026-27">

            <label>試合数</label>
            <input id="season-matches" type="number" min="0" value="0">

            <label>勝利数</label>
            <input id="season-wins" type="number" min="0" value="0">

            <label>引き分け数</label>
            <input id="season-draws" type="number" min="0" value="0">

            <label>敗戦数</label>
            <input id="season-losses" type="number" min="0" value="0">

            <label>総得点</label>
            <input id="season-goals-for" type="number" min="0" value="0">

            <label>総失点</label>
            <input id="season-goals-against" type="number" min="0" value="0">

            <label>リーグ順位</label>
            <input id="season-position" type="number" min="1">

            <label>獲得タイトル</label>
            <input id="season-titles" placeholder="例：リーグ優勝、カップ戦優勝">

            <div class="form-actions">
                <button class="secondary-btn" id="cancel-season-stats">戻る</button>
                <button class="primary-btn" id="save-season-stats">保存する</button>
            </div>
        </div>
    `;

        document.getElementById("cancel-season-stats")
            .addEventListener("click", renderSeasonStats);

        document.getElementById("save-season-stats")
            .addEventListener("click", () => {
                const name = document.getElementById("season-name").value.trim();

                if (!name) {
                    alert("シーズン名を入力してください。");
                    return;
                }

                const seasons = loadSeasonStats();

                // マイクラブの所属選手を自動登録
                const seasonPlayers = players.map(player => ({
                    id: createId(),
                    clubPlayerId: player.id,
                    name: player.name,
                    position: player.position || "",
                    appearances: 0,
                    goals: 0,
                    assists: 0,
                    cleanSheets: 0,
                    mvps: 0
                }));

                seasons.push({
                    id: createId(),
                    name,
                    matches: Number(document.getElementById("season-matches").value) || 0,
                    wins: Number(document.getElementById("season-wins").value) || 0,
                    draws: Number(document.getElementById("season-draws").value) || 0,
                    losses: Number(document.getElementById("season-losses").value) || 0,
                    goalsFor: Number(document.getElementById("season-goals-for").value) || 0,
                    goalsAgainst: Number(document.getElementById("season-goals-against").value) || 0,
                    position: Number(document.getElementById("season-position").value) || 0,
                    titles: document.getElementById("season-titles").value.trim(),
                    players: seasonPlayers
                });

                saveSeasonStats(seasons);
                renderSeasonStats();
            });
    }


    // シーズン詳細
    // シーズン詳細
    function showSeasonStatsDetail(index) {
        const seasons = loadSeasonStats();
        const season = seasons[index];
        const container = document.getElementById("season-stats-content");

        if (!season || !container) return;

        if (!Array.isArray(season.players)) season.players = [];

        const players = season.players;

        const topScorers = [...players]
            .filter(player => Number(player.goals) > 0)
            .sort((a, b) => (b.goals || 0) - (a.goals || 0));

        const topAssists = [...players]
            .filter(player => Number(player.assists) > 0)
            .sort((a, b) => (b.assists || 0) - (a.assists || 0));

        const positionGroups = [
            { name: "GOALKEEPERS", label: "GK", positions: ["GK"] },
            { name: "DEFENDERS", label: "DF", positions: ["CB", "LB", "RB", "LWB", "RWB"] },
            { name: "MIDFIELDERS", label: "MF", positions: ["CDM", "CM", "CAM", "LM", "RM"] },
            { name: "FORWARDS", label: "FW", positions: ["LW", "RW", "ST", "CF"] }
        ];

        const groupedPlayerHTML = `
    <div class="season-position-grid">
        ${positionGroups.map(group => {
            const groupPlayers = players
                .map((player, index) => ({ player, index }))
                .filter(item =>
                    group.positions.includes(
                        String(item.player.position || "").toUpperCase()
                    )
                );

            return `
                <section class="season-position-column">
                    <h3 class="season-position-heading">
                        ${group.label}
                        <span>${groupPlayers.length} PLAYERS</span>
                    </h3>

                    <div class="season-position-players">
                        ${groupPlayers.length === 0
                    ? `<p class="empty-history">選手なし</p>`
                    : groupPlayers.map(({ player, index }) => `
                                <div class="season-player-card">
                                    <strong>${escapeHTML(player.name)}</strong>
                                    <span>${escapeHTML(player.position || "--")}</span>
                                    <div>
    出場 ${Number(player.appearances) || 0}
    ／ G ${Number(player.goals) || 0}
    ／ A ${Number(player.assists) || 0}
    ／ 評価 ${Number(player.mvps) || 0}
</div>
                                    <div class="season-player-actions">
                                        <button class="secondary-btn" data-edit-player="${index}">編集</button>
                                        <button class="danger-btn" data-delete-player="${index}">削除</button>
                                    </div>
                                </div>
                            `).join("")
                }
                    </div>
                </section>
            `;
        }).join("")}
    </div>
`;
        const otherPlayers = players
            .map((player, playerIndex) => ({ player, playerIndex }))
            .filter(item => !positionGroups.some(group =>
                group.positions.includes(
                    String(item.player.position || "").toUpperCase()
                )
            ));

        const otherPlayersHTML = otherPlayers.length ? `
    <div class="season-position-group">
        <div class="position-group-header">
            <span class="position-group-name">OTHER POSITIONS</span>
            <span class="position-group-count">
                OTHER / ${otherPlayers.length} PLAYERS
            </span>
        </div>
        <div class="season-position-players">
            ${otherPlayers.map(({ player, playerIndex }) => `
                <div class="season-player-card">
                    <h4>${escapeHTML(player.name)}</h4>
                    <p>出場：${player.appearances || 0}試合</p>
                    <p>ゴール：${player.goals || 0}</p>
                    <p>アシスト：${player.assists || 0}</p>
                    <p>クリーンシート：${player.cleanSheets || 0}</p>
                    <p>評価：${player.mvps || 0}</p>
                    <button class="secondary-btn"
                        data-edit-player="${playerIndex}">編集</button>
                    <button class="danger-btn"
                        data-delete-player="${playerIndex}">削除</button>
                </div>
            `).join("")}
        </div>
    </div>
` : "";

        container.innerHTML = `
        <button class="secondary-btn" id="back-season-stats">
            ← 一覧に戻る
        </button>

        <div class="season-player-header">
            <h3>${escapeHTML(season.name)}</h3>
            <button class="secondary-btn" id="edit-season-result">
                ✎ 試合結果を編集
            </button>
        </div>

        <div class="season-summary">
            <p>試合数：${Number(season.matches) || 0}</p>
            <p>成績：
                ${Number(season.wins) || 0}勝
                ${Number(season.draws) || 0}分
                ${Number(season.losses) || 0}敗
            </p>
            <p>得点：${Number(season.goalsFor) || 0}
                ／ 失点：${Number(season.goalsAgainst) || 0}
            </p>
            <p>リーグ順位：${season.position || "未入力"}位</p>
            <p>タイトル：${escapeHTML(season.titles || "なし")}</p>
                    <div class="season-mvp-card">
            <div class="season-mvp-icon">🏆</div>
            <div class="season-mvp-info">
                <span class="season-mvp-label">SEASON MVP</span>
                <h3>${escapeHTML(season.mvpPlayerName || "未選出")}</h3>
                <p>${escapeHTML(season.mvpComment || "今シーズンのMVPを選出しよう")}</p>
            </div>
            <button class="primary-btn" id="edit-season-mvp">
                ${season.mvpPlayerName ? "MVPを変更" : "MVPを選出"}
            </button>
        </div>
        </div>

        <div class="season-player-header">
            <h3>選手成績</h3>
            <button class="primary-btn" id="add-player-season-stats">
                ＋ 選手を追加
            </button>
        </div>

                <div class="season-player-list">
            ${players.length === 0
                ? `<p class="empty-history">選手成績はまだ登録されていません。</p>`
                : groupedPlayerHTML + otherPlayersHTML
            }
        </div>

        <div class="season-leaderboards">
            <div class="season-leaderboard">
                <h3>得点ランキング</h3>
                ${topScorers.length
                ? topScorers.map((p, i) => `
                        <p>${i + 1}位　${escapeHTML(p.name)}　
                        <strong>${p.goals || 0}ゴール</strong></p>
                    `).join("")
                : "<p>データなし</p>"
            }
            </div>

            <div class="season-leaderboard">
                <h3>アシストランキング</h3>
                ${topAssists.length
                ? topAssists.map((p, i) => `
                        <p>${i + 1}位　${escapeHTML(p.name)}　
                        <strong>${p.assists || 0}アシスト</strong></p>
                    `).join("")
                : "<p>データなし</p>"
            }
            </div>
        </div>
    `;

        document.getElementById("back-season-stats")
            .addEventListener("click", renderSeasonStats);

        document.getElementById("edit-season-result")
            .addEventListener("click", () => openSeasonResultEditForm(index));

        document.getElementById("add-player-season-stats")
            .addEventListener("click", () => openPlayerSeasonStatsForm(index));

        container.querySelectorAll("[data-edit-player]")
            .forEach(button => {
                button.addEventListener("click", () => {
                    openPlayerSeasonStatsForm(
                        index,
                        Number(button.dataset.editPlayer)
                    );
                });
            });

        document.getElementById("edit-season-mvp")
            ?.addEventListener("click", () => {
                openSeasonMVPForm(index);
            });
        container.querySelectorAll("[data-delete-player]")
            .forEach(button => {
                button.addEventListener("click", () => {
                    deletePlayerSeasonStats(
                        index,
                        Number(button.dataset.deletePlayer)
                    );
                });
            });
    }
    function openSeasonMVPForm(seasonIndex) {
        const seasons = loadSeasonStats();
        const season = seasons[seasonIndex];

        if (!season) return;

        const players = Array.isArray(season.players)
            ? season.players
            : [];

        if (players.length === 0) {
            alert("先に選手成績を登録してください。");
            return;
        }

        const playerOptions = players.map((player, index) => `
        <option value="${index}"
            ${season.mvpPlayerId === player.id ? "selected" : ""}>
            ${escapeHTML(player.name)}
        </option>
    `).join("");

        const container = document.getElementById("season-stats-content");

        container.innerHTML = `
        <button class="secondary-btn" id="cancel-season-mvp">
            ← 戻る
        </button>

        <div class="season-mvp-form">
            <h2>🏆 シーズンMVP選出</h2>
            <p>${escapeHTML(season.name)} の最優秀選手を選ぼう。</p>

            <label for="season-mvp-player">MVP選手</label>
            <select id="season-mvp-player">
                ${playerOptions}
            </select>

            <label for="season-mvp-comment">選出理由・コメント</label>
            <textarea id="season-mvp-comment"
                placeholder="例：チーム最多得点で優勝に貢献！">${escapeHTML(season.mvpComment || "")}</textarea>

            <button class="primary-btn" id="save-season-mvp">
                MVPを保存
            </button>
        </div>
    `;

        document.getElementById("cancel-season-mvp")
            .addEventListener("click", () => showSeasonStatsDetail(seasonIndex));

        document.getElementById("save-season-mvp")
            .addEventListener("click", () => {
                const selectedIndex = Number(
                    document.getElementById("season-mvp-player").value
                );

                const selectedPlayer = players[selectedIndex];

                if (!selectedPlayer) {
                    alert("MVP選手を選択してください。");
                    return;
                }

                season.mvpPlayerId = selectedPlayer.id || null;
                season.mvpPlayerName = selectedPlayer.name;
                season.mvpComment = document
                    .getElementById("season-mvp-comment")
                    .value.trim();

                saveSeasonStats(seasons);
                showSeasonStatsDetail(seasonIndex);

                alert("シーズンMVPを保存しました！");
            });
    }


    // 試合結果編集
    function openSeasonResultEditForm(index) {
        const seasons = loadSeasonStats();
        const season = seasons[index];
        const container = document.getElementById("season-stats-content");

        if (!season || !container) return;

        container.innerHTML = `
        <div class="season-stats-form">
            <h3>試合結果を編集</h3>

            <label>シーズン名</label>
            <input id="edit-season-name"
                value="${escapeHTML(season.name || "")}">

            <label>試合数</label>
            <input id="edit-season-matches" type="number" min="0"
                value="${Number(season.matches) || 0}">

            <label>勝利数</label>
            <input id="edit-season-wins" type="number" min="0"
                value="${Number(season.wins) || 0}">

            <label>引き分け数</label>
            <input id="edit-season-draws" type="number" min="0"
                value="${Number(season.draws) || 0}">

            <label>敗戦数</label>
            <input id="edit-season-losses" type="number" min="0"
                value="${Number(season.losses) || 0}">

            <label>総得点</label>
            <input id="edit-season-goals-for" type="number" min="0"
                value="${Number(season.goalsFor) || 0}">

            <label>総失点</label>
            <input id="edit-season-goals-against" type="number" min="0"
                value="${Number(season.goalsAgainst) || 0}">

            <label>リーグ順位</label>
            <input id="edit-season-position" type="number" min="1"
                value="${Number(season.position) || 0}">

            <label>獲得タイトル</label>
            <input id="edit-season-titles"
                value="${escapeHTML(season.titles || "")}">

            <div class="form-actions">
                <button class="secondary-btn" id="cancel-season-result-edit">
                    戻る
                </button>

                <button class="primary-btn" id="save-season-result-edit">
                    保存する
                </button>
            </div>
        </div>
    `;

        document.getElementById("cancel-season-result-edit")
            .addEventListener("click", () => showSeasonStatsDetail(index));

        document.getElementById("save-season-result-edit")
            .addEventListener("click", () => {
                const name = document.getElementById("edit-season-name")
                    .value.trim();

                if (!name) {
                    alert("シーズン名を入力してください。");
                    return;
                }

                const matches = Number(document.getElementById("edit-season-matches").value) || 0;
                const wins = Number(document.getElementById("edit-season-wins").value) || 0;
                const draws = Number(document.getElementById("edit-season-draws").value) || 0;
                const losses = Number(document.getElementById("edit-season-losses").value) || 0;

                if (wins + draws + losses !== matches) {
                    alert("試合数と勝利数・引き分け数・敗戦数の合計が一致していません。");
                    return;
                }

                seasons[index] = {
                    ...season,
                    name,
                    matches,
                    wins,
                    draws,
                    losses,
                    goalsFor: Number(document.getElementById("edit-season-goals-for").value) || 0,
                    goalsAgainst: Number(document.getElementById("edit-season-goals-against").value) || 0,
                    position: Number(document.getElementById("edit-season-position").value) || 0,
                    titles: document.getElementById("edit-season-titles").value.trim()
                };

                saveSeasonStats(seasons);
                showSeasonStatsDetail(index);
            });
    }

    // 選手成績の登録・編集

    function openPlayerSeasonStatsForm(seasonIndex, playerIndex = null) {
        const seasons = loadSeasonStats();
        const season = seasons[seasonIndex];
        const container = document.getElementById("season-stats-content");

        if (!season || !container) return;

        if (!Array.isArray(season.players)) season.players = [];

        const player = playerIndex !== null
            ? season.players[playerIndex]
            : null;

        if (playerIndex !== null && !player) return;

        const positions = [
            "GK", "CB", "LB", "RB", "LWB", "RWB",
            "CDM", "CM", "CAM", "LM", "RM",
            "LW", "RW", "CF", "ST"
        ];

        container.innerHTML = `
        <div class="season-stats-form">
            <h3>${player ? "選手成績を編集" : "選手成績を登録"}</h3>

            <label>選手名</label>
            <input id="season-player-name"
                value="${escapeHTML(player?.name || "")}"
                placeholder="選手名を入力">

            <label>ポジション</label>
            <select id="season-player-position">
                <option value="">選択してください</option>
                ${positions.map(position => `
                    <option value="${position}"
                        ${player?.position === position ? "selected" : ""}>
                        ${position}
                    </option>
                `).join("")}
            </select>

            <label>出場試合数</label>
            <input id="season-player-appearances"
                type="number" min="0" value="${player?.appearances || 0}">

            <label>ゴール数</label>
            <input id="season-player-goals"
                type="number" min="0" value="${player?.goals || 0}">

            <label>アシスト数</label>
            <input id="season-player-assists"
                type="number" min="0" value="${player?.assists || 0}">

            <label>クリーンシート数</label>
            <input id="season-player-clean-sheets"
                type="number" min="0" value="${player?.cleanSheets || 0}">

            <label>試合評価</label>
            <input id="season-player-mvps"
                type="number" min="0" value="${player?.mvps || 0}">

            <div class="form-actions">
                <button class="secondary-btn" id="cancel-player-season-stats">
                    戻る
                </button>
                <button class="primary-btn" id="save-player-season-stats">
                    保存する
                </button>
            </div>
        </div>
    `;

        document.getElementById("cancel-player-season-stats")
            .addEventListener("click", () => showSeasonStatsDetail(seasonIndex));

        document.getElementById("save-player-season-stats")
            .addEventListener("click", () => {
                const name = document.getElementById("season-player-name")
                    .value.trim();

                const position = document.getElementById("season-player-position")
                    .value;

                if (!name) {
                    alert("選手名を入力してください。");
                    return;
                }

                const playerData = {
                    ...(player || {}),
                    id: player?.id || createId(),
                    name,
                    position,
                    appearances: Number(
                        document.getElementById("season-player-appearances").value
                    ) || 0,
                    goals: Number(
                        document.getElementById("season-player-goals").value
                    ) || 0,
                    assists: Number(
                        document.getElementById("season-player-assists").value
                    ) || 0,
                    cleanSheets: Number(
                        document.getElementById("season-player-clean-sheets").value
                    ) || 0,
                    mvps: Number(
                        document.getElementById("season-player-mvps").value
                    ) || 0
                };

                if (playerIndex !== null) {
                    season.players[playerIndex] = playerData;
                } else {
                    season.players.push(playerData);
                }

                saveSeasonStats(seasons);
                showSeasonStatsDetail(seasonIndex);
            });
    }


    // 選手成績削除
    function deletePlayerSeasonStats(seasonIndex, playerIndex) {
        if (!confirm("この選手成績を削除しますか？")) return;

        const seasons = loadSeasonStats();
        const season = seasons[seasonIndex];

        if (!season || !Array.isArray(season.players)) return;

        season.players.splice(playerIndex, 1);

        saveSeasonStats(seasons);
        showSeasonStatsDetail(seasonIndex);
    }

    // シーズン削除
    function deleteSeasonStats(index) {
        if (!confirm("このシーズン成績を削除しますか？")) return;

        const seasons = loadSeasonStats();
        seasons.splice(index, 1);

        saveSeasonStats(seasons);
        renderSeasonStats();
    }
    /* ========================================
       CLUB LEGENDS
    ======================================== */

    // 全シーズンの選手成績を集計
    function getClubLegendsData() {
        const seasons = loadSeasonStats();
        const playerMap = new Map();

        seasons.forEach(season => {
            if (!Array.isArray(season.players)) return;

            season.players.forEach(player => {
                const name = String(player.name || "").trim();
                if (!name) return;

                const key = name.toLowerCase();

                if (!playerMap.has(key)) {
                    playerMap.set(key, {
                        name,
                        goals: 0,
                        assists: 0,
                        appearances: 0,
                        weightedRating: 0,
                        ratingAppearances: 0,
                        seasons: new Set()
                    });
                }

                const record = playerMap.get(key);

                const appearances = Math.max(
                    0,
                    Number(player.appearances) || 0
                );

                const goals = Number(player.goals) || 0;
                const assists = Number(player.assists) || 0;
                const rating = Number(player.rating ?? player.mvps) || 0;

                record.goals += goals;
                record.assists += assists;
                record.appearances += appearances;

                if (rating > 0) {
                    const weight = appearances > 0 ? appearances : 1;

                    record.weightedRating += rating * weight;
                    record.ratingAppearances += weight;
                }

                record.seasons.add(season.name || "名称未設定");
            });
        });

        return Array.from(playerMap.values()).map(player => ({
            ...player,
            averageRating: player.ratingAppearances > 0
                ? player.weightedRating / player.ratingAppearances
                : 0,
            seasonCount: player.seasons.size
        }));
    }


    // ランキング1つ分を描画
    function renderLegendRanking(elementId, players, valueKey, unit, decimals = 0) {
        const container = document.getElementById(elementId);
        if (!container) return;

        const ranking = [...players]
            .filter(player => Number(player[valueKey]) > 0)
            .sort((a, b) => b[valueKey] - a[valueKey])
            .slice(0, 10);

        if (ranking.length === 0) {
            container.innerHTML = `
            <div class="legend-empty">
                <p>まだランキングデータがありません。</p>
            </div>
        `;
            return;
        }

        container.innerHTML = `
        <div class="legend-ranking-list">
            ${ranking.map((player, index) => `
                <div class="legend-ranking-item">
                    <span class="legend-rank-number rank-${index + 1}">
                        ${String(index + 1).padStart(2, "0")}
                    </span>

                    <div class="legend-player-info">
                        <strong>${escapeHTML(player.name)}</strong>
                        <small>${player.seasonCount}シーズン記録</small>
                    </div>

                    <div class="legend-player-value">
                        <strong>
                            ${Number(player[valueKey]).toFixed(decimals)}
                        </strong>
                        <small>${unit}</small>
                    </div>
                </div>
            `).join("")}
        </div>
    `;
    }


    // CLUB LEGENDS 全体を描画
    function renderClubLegends() {
        const players = getClubLegendsData();

        renderLegendRanking(
            "legend-goals-ranking",
            players,
            "goals",
            "GOALS"
        );

        renderLegendRanking(
            "legend-assists-ranking",
            players,
            "assists",
            "ASSISTS"
        );

        renderLegendRanking(
            "legend-rating-ranking",
            players,
            "averageRating",
            "RATING",
            2
        );

        renderLegendRanking(
            "legend-appearances-ranking",
            players,
            "appearances",
            "MATCHES"
        );

        renderLegendRanking(
            "legend-seasons-ranking",
            players,
            "seasonCount",
            "SEASONS"
        );
    }
});
