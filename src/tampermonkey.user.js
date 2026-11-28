// ==UserScript==
// @name         Evo Bypass - Backend Link Resolver
// @namespace    https://evo-backened.onrender.com/
// @version      1.1.0
// @description  Send supported short links to the Evo Bypass backend resolver.
// @match        *://*/*
// @connect      evo-backened.onrender.com
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// ==/UserScript==

(() => {
  "use strict";

  const API = "https://evo-backened.onrender.com/api/v1/tampermonkey/resolve";
  const PROVIDERS = [
    "linkvertise.com", "linkvertise.net",
    "lootlinks.co", "loot-link.com", "lootlinks.com",
    "work.ink", "link-target.net", "boostylink.com"
  ];
  const BUTTON_ATTR = "data-evo-tm-button";

  function isSupported(raw) {
    try {
      const host = new URL(raw, location.href).hostname.toLowerCase().replace(/^www\./, "");
      return PROVIDERS.some(domain => host === domain || host.endsWith("." + domain));
    } catch {
      return false;
    }
  }

  function getApiKey() {
    let key = GM_getValue("evo_api_key", "");
    if (!key) {
      key = prompt("Evo Bypass API key (leave blank if the backend does not require one):") || "";
      if (key) GM_setValue("evo_api_key", key);
    }
    return key.trim();
  }

  function toast(message, link) {
    let box = document.getElementById("evo-tm-toast");
    if (!box) {
      box = document.createElement("div");
      box.id = "evo-tm-toast";
      Object.assign(box.style, {
        position: "fixed", right: "18px", bottom: "18px", zIndex: "2147483647",
        maxWidth: "min(420px, calc(100vw - 36px))", padding: "13px 16px",
        borderRadius: "12px", background: "#151923", color: "#fff",
        boxShadow: "0 8px 30px #0007", font: "13px/1.5 system-ui, sans-serif",
        overflowWrap: "anywhere"
      });
      document.documentElement.appendChild(box);
    }
    box.replaceChildren(document.createTextNode(message));
    if (link) {
      const a = document.createElement("a");
      a.href = link;
      a.textContent = " Open destination";
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.style.color = "#8fc5ff";
      box.appendChild(a);
    }
    clearTimeout(box._evoTimer);
    box._evoTimer = setTimeout(() => box.remove(), 9000);
  }

  function resolve(url, button) {
    if (button) {
      button.disabled = true;
      button.textContent = "Resolving…";
    }
    const key = getApiKey();
    const headers = { "Content-Type": "application/json" };
    if (key) headers.Authorization = "Bearer " + key;

    GM_xmlhttpRequest({
      method: "POST",
      url: API,
      headers,
      data: JSON.stringify({ url }),
      timeout: 20000,
      onload(response) {
        let data;
        try { data = JSON.parse(response.responseText); }
        catch { data = null; }
        if (response.status < 200 || response.status >= 300) {
          toast(data?.error || "Evo backend returned HTTP " + response.status);
        } else if (data?.success && data?.finalUrl) {
          toast("Resolved via " + (data.provider || "Evo Bypass") + ":", data.finalUrl);
        } else {
          toast(data?.error || "No ordinary redirect destination was found.");
        }
        if (button) {
          button.disabled = false;
          button.textContent = "Evo resolve";
        }
      },
      onerror() {
        toast("Could not connect to the Evo Bypass backend.");
        if (button) {
          button.disabled = false;
          button.textContent = "Evo resolve";
        }
      },
      ontimeout() {
        toast("Evo Bypass request timed out.");
        if (button) {
          button.disabled = false;
          button.textContent = "Evo resolve";
        }
      }
    });
  }

  function makeButton(url) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Evo resolve";
    button.setAttribute(BUTTON_ATTR, "1");
    Object.assign(button.style, {
      margin: "3px 6px", padding: "4px 8px", border: "0",
      borderRadius: "7px", background: "#6757e8", color: "#fff",
      font: "12px system-ui, sans-serif", cursor: "pointer"
    });
    button.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      resolve(url, button);
    });
    return button;
  }

  function scan(root = document) {
    const anchors = [];
    if (root instanceof HTMLAnchorElement) anchors.push(root);
    if (root.querySelectorAll) anchors.push(...root.querySelectorAll("a[href]"));
    for (const anchor of anchors) {
      if (!anchor.isConnected || anchor.hasAttribute(BUTTON_ATTR) || !isSupported(anchor.href)) continue;
      anchor.insertAdjacentElement("afterend", makeButton(anchor.href));
    }
  }

  if (isSupported(location.href)) {
    const currentButton = makeButton(location.href);
    currentButton.textContent = "Resolve this page with Evo";
    Object.assign(currentButton.style, {
      position: "fixed", right: "18px", top: "18px", zIndex: "2147483646",
      padding: "10px 14px", fontSize: "13px", boxShadow: "0 5px 20px #0005"
    });
    document.documentElement.appendChild(currentButton);
  }

  GM_registerMenuCommand("Set Evo Bypass API key", () => {
    const current = GM_getValue("evo_api_key", "");
    const next = prompt("Enter your Evo Bypass API key. Leave blank to clear it:", current);
    if (next !== null) GM_setValue("evo_api_key", next.trim());
  });

  scan();
  const observer = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) scan(node);
      }
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
