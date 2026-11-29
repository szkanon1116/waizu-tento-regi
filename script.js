
const DENOMS = [
  {value:10000,label:"10,000円",key:"10000",target:0},
  {value:5000,label:"5,000円",key:"5000",target:2},
  {value:1000,label:"1,000円",key:"1000",target:null},
  {value:500,label:"500円",key:"500",target:5},
  {value:100,label:"100円",key:"100",target:80},
  {value:50,label:"50円",key:"50",target:50},
  {value:10,label:"10円",key:"10",target:0},
  {value:5,label:"5円",key:"5",target:0},
  {value:1,label:"1円",key:"1",target:0}
];

const TARGET = 50000;
const $ = id => document.getElementById(id);

function yen(value) {
  return Number(value).toLocaleString("ja-JP") + "円";
}

function timeText() {
  return new Date().toLocaleString("ja-JP", {
    month:"2-digit",
    day:"2-digit",
    hour:"2-digit",
    minute:"2-digit"
  });
}

function buildRows() {
  $("moneyRows").innerHTML = DENOMS.map(d => `
    <tr>
      <td>${d.label}</td>
      <td>
        <input
          type="number"
          min="0"
          step="1"
          inputmode="numeric"
          value="0"
          data-key="${d.key}"
          aria-label="${d.label}の枚数"
        >
      </td>
      <td class="amount" id="amount-${d.key}">0円</td>
    </tr>
  `).join("");

  document.querySelectorAll(".money-table input").forEach(input => {
    input.addEventListener("input", updateTotal);
  });
}

function getCounts() {
  const counts = {};

  document.querySelectorAll(".money-table input").forEach(input => {
    const raw = input.value.trim();
    counts[input.dataset.key] = raw === "" ? 0 : Number(raw);
  });

  return counts;
}

function updateTotal() {
  const counts = getCounts();
  let total = 0;

  DENOMS.forEach(d => {
    const amount = (Number(counts[d.key]) || 0) * d.value;
    total += amount;
    $("amount-" + d.key).textContent = yen(amount);
  });

  $("currentTotal").textContent = yen(total);
  $("result").classList.add("hidden");
  $("errorCard").classList.add("hidden");

  return total;
}

// 50,000円ぴったりを絶対条件とし、
// その範囲内で不要ランキングに沿って回収する。
function findRemainder(counts) {
  const base = 50001n;

  const penalty = {
    tenThousand: base ** 5n,
    smallCoins: base ** 4n,
    fiveThousand: base ** 3n,
    fiveHundred: base ** 2n,
    hundred: base,
    fifty: 1n
  };

  const items = [];

  function addBoundedItems(value, key, count, costPerCoin) {
    let remaining = count;
    let block = 1;

    while (remaining > 0) {
      const qty = Math.min(block, remaining);

      items.push({
        value: value * qty,
        key: key,
        count: qty,
        cost: costPerCoin * BigInt(qty)
      });

      remaining -= qty;
      block *= 2;
    }
  }

  DENOMS.forEach(d => {
    const count = counts[d.key];

    if (!count) return;

    if (d.value === 10000) {
      addBoundedItems(
        d.value, d.key, count, penalty.tenThousand
      );
    }

    else if ([1, 5, 10].includes(d.value)) {
      addBoundedItems(
        d.value, d.key, count, penalty.smallCoins
      );
    }

    else if (d.value === 5000) {
      addBoundedItems(
        d.value, d.key, Math.min(count, 2), 0n
      );

      addBoundedItems(
        d.value, d.key, Math.max(0, count - 2),
        penalty.fiveThousand
      );
    }

    else if (d.value === 500) {
      addBoundedItems(
        d.value, d.key, Math.min(count, 5), 0n
      );

      addBoundedItems(
        d.value, d.key, Math.max(0, count - 5),
        penalty.fiveHundred
      );
    }

    else if (d.value === 100) {
      addBoundedItems(
        d.value, d.key, Math.min(count, 80), 0n
      );

      addBoundedItems(
        d.value, d.key, Math.max(0, count - 80),
        penalty.hundred
      );
    }

    else if (d.value === 50) {
      addBoundedItems(
        d.value, d.key, Math.min(count, 50), 0n
      );

      addBoundedItems(
        d.value, d.key, Math.max(0, count - 50),
        penalty.fifty
      );
    }

    else {
      addBoundedItems(
        d.value, d.key, count, 0n
      );
    }
  });

  const dp = new Array(TARGET + 1).fill(null);

  dp[0] = {
    score: 0n,
    used: Object.fromEntries(
      DENOMS.map(d => [d.key, 0])
    )
  };

  for (const item of items) {
    for (let amount = TARGET; amount >= item.value; amount--) {
      const previous = dp[amount - item.value];

      if (!previous) continue;

      const score = previous.score + item.cost;

      if (!dp[amount] || score < dp[amount].score) {
        const used = {...previous.used};

        used[item.key] += item.count;

        dp[amount] = {
          score: score,
          used: used
        };
      }
    }
  }

  if (!dp[TARGET]) return null;

  return dp[TARGET].used;
}

function showError(message) {
  $("errorMessage").textContent = message;
  $("errorCard").classList.remove("hidden");
  $("result").classList.add("hidden");
}

function renderAmountList(elementId, counts, hideZero = true) {
  const rows = DENOMS.filter(d =>
    !hideZero || counts[d.key] > 0
  );

  if (!rows.length) {
    $(elementId).innerHTML =
      `<div class="empty-row">該当する金種はありません</div>`;
    return;
  }

  $(elementId).innerHTML = rows.map(d => `
    <div class="amount-row">
      <span class="name">${d.label}</span>

      <span class="right">
        <span class="count">
          ${counts[d.key].toLocaleString("ja-JP")}枚
        </span>

        <span class="value">
          ${yen(counts[d.key] * d.value)}
        </span>
      </span>
    </div>
  `).join("");
}

function calculate() {
  const inputs = [
    ...document.querySelectorAll(".money-table input")
  ];

  for (const input of inputs) {
    const value = input.value.trim();

    if (
      value !== "" &&
      (
        !/^\d+$/.test(value) ||
        !Number.isSafeInteger(Number(value))
      )
    ) {
      showError("枚数は0以上の整数で入力してください。");
      return;
    }
  }

  const counts = getCounts();

  const total = DENOMS.reduce(
    (sum, d) => sum + counts[d.key] * d.value,
    0
  );

  if (total < TARGET) {
    showError(
      "現在のレジ金が50,000円未満です。入力内容を確認してください。"
    );
    return;
  }

  const remainder = findRemainder(counts);

  if (!remainder) {
    showError(
      "この金種構成では50,000円ぴったりを残せません。入力した枚数を確認してください。"
    );
    return;
  }

  const take = {};

  DENOMS.forEach(d => {
    take[d.key] = counts[d.key] - remainder[d.key];
  });

  const sales = total - TARGET;
  const timestamp = timeText();

  $("registeredTotal").textContent = yen(total);

  $("inputTime").textContent =
    "🕒 " + timestamp + " 入力";

  $("salesTotal").textContent = yen(sales);
  $("takeTotal").textContent = yen(sales);

  $("completedTime").textContent =
    timestamp + " に処理しました";

  renderAmountList("enteredList", counts);
  renderAmountList("takeList", take);
  renderAmountList("remainList", remainder);

  const warnings = [];

  DENOMS.forEach(d => {
    if (
      d.target !== null &&
      remainder[d.key] !== d.target
    ) {
      warnings.push(
        `${d.label}：${remainder[d.key]}枚（目安 ${d.target}枚）`
      );
    }
  });

  if (warnings.length) {
    $("warnings").innerHTML =
      "<strong>釣り銭目安との差</strong>" +
      warnings.join("<br>");

    $("warnings").classList.remove("hidden");
  } else {
    $("warnings").classList.add("hidden");
  }

  $("result").classList.remove("hidden");
  $("errorCard").classList.add("hidden");

  $("result").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

$("calculateBtn").addEventListener("click", calculate);

$("clearBtn").addEventListener("click", () => {
  document.querySelectorAll(".money-table input").forEach(input => {
    input.value = "0";
  });

  updateTotal();
});

buildRows();
updateTotal();
