/*
 * Classic Windows 98 Menu Bar controller.
 * Every menu item dispatches a real action handler via window.AppActions.
 */
(function (root) {
  "use strict";

  function initMenuBar(actions) {
    const bar = document.getElementById("menu-bar");
    if (!bar) return;
    let openMenu = null;

    const menus = [...bar.querySelectorAll(".menu")].map((el) => ({
      el,
      title: el.querySelector(".menu-title"),
      panel: el.querySelector(".menu-dropdown"),
      items: [...el.querySelectorAll('[role="menuitem"]')]
    }));

    function closeMenu() {
      if (!openMenu) return;
      openMenu.panel.hidden = true;
      openMenu.el.classList.remove("open");
      openMenu.title.setAttribute("aria-expanded", "false");
      openMenu = null;
    }

    function showMenu(menu, focusFirstItem = false) {
      closeMenu();
      menu.panel.hidden = false;
      menu.el.classList.add("open");
      menu.title.setAttribute("aria-expanded", "true");
      openMenu = menu;
      if (focusFirstItem && menu.items[0]) menu.items[0].focus();
    }

    menus.forEach((menu, index) => {
      menu.title.addEventListener("click", (e) => {
        e.stopPropagation();
        if (openMenu === menu) closeMenu();
        else showMenu(menu);
      });

      menu.title.addEventListener("mouseenter", () => {
        if (openMenu && openMenu !== menu) showMenu(menu);
      });

      menu.title.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          showMenu(menu, true);
        }
      });

      menu.items.forEach((item, itemIndex) => {
        item.addEventListener("click", () => {
          closeMenu();
          const actionName = item.dataset.action;
          if (actionName && actions && typeof actions[actionName] === "function") {
            actions[actionName]();
          }
        });

        item.addEventListener("keydown", (e) => {
          const move = (to) => {
            e.preventDefault();
            menu.items[(to + menu.items.length) % menu.items.length].focus();
          };
          if (e.key === "ArrowDown") move(itemIndex + 1);
          else if (e.key === "ArrowUp") move(itemIndex - 1);
          else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            const isRtl = document.documentElement.dir === "rtl";
            const delta = (e.key === "ArrowRight" ? 1 : -1) * (isRtl ? -1 : 1);
            const next = menus[(index + delta + menus.length) % menus.length];
            showMenu(next, true);
          }
        });
      });
    });

    document.addEventListener("click", (e) => {
      if (openMenu && !bar.contains(e.target)) closeMenu();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && openMenu) {
        const title = openMenu.title;
        closeMenu();
        title.focus();
      }
    });
  }

  root.initMenuBar = initMenuBar;
})(window);
