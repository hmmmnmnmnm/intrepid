"""Smoke-test the shipped game in an isolated Chromium context.

Install Python Playwright and its Chromium, then run python game/test/browser.py.
The fixture intercepts just the two local release files without a web server.
"""

import argparse
import json
from math import radians
from struct import unpack
import re
from pathlib import Path
import sys
from time import monotonic
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "renders/work/game"
HOME = "https://flight.test/intrepid/game/"
FILES = {
    "/intrepid/game/": ("game/index.html", "text/html; charset=utf-8"),
    "/intrepid/viewer/payload/Intrepid.glb": ("viewer/payload/Intrepid.glb", "model/gltf-binary"),
}


def run(options, browser):
    context = browser.new_context(
        viewport={"width": options.width, "height": round(options.width * 9 / 16)},
        device_scale_factor=1,
        service_workers="block",
        storage_state=(OUT / (options.resume[0] + "-" + options.resume[1] + ".json")) if options.resume else None,
    )
    errors, requests = [], []
    started = monotonic()
    OUT.mkdir(parents=True, exist_ok=True)

    def respond(route):
        url = urlsplit(route.request.url)
        if url.netloc != "flight.test" or url.path not in FILES:
            errors.append("Unexpected request " + url.path[:120])
            return route.abort()
        name, mime = FILES[url.path]
        requests.append(name)
        route.fulfill(path=ROOT / "docs" / name, content_type=mime)

    context.route("**/*", respond)
    page = context.new_page()
    page.set_default_timeout(12000)
    page.on("pageerror", lambda error: errors.append(str(error)[:400]))
    page.on("console", lambda msg: errors.append(msg.text[:400]) if msg.type == "error" else None)
    # A silent metering branch observes actual Web Audio output. It never
    # feeds the destination and is isolated to the temporary test context.
    page.add_init_script("""(() => {
      // Report the display cadence of the recent uninterrupted frames.
      const times = []
      const watch = t => {
        times.push(t)
        if(times.length > 90)times.shift()
        requestAnimationFrame(watch)
      }
      requestAnimationFrame(watch)
      window.cadence = () => {
        const tail = times.filter(t => times.at(-1) - t < 1400)
        return tail.length > 6 ? Math.round((tail.length-1)*1000/(tail.at(-1)-tail[0])) : null
      }
      const connect = AudioNode.prototype.connect
      AudioNode.prototype.connect = function(...args){
        const result = connect.apply(this, args)
        if (args[0] === this.context.destination) {
          const meter = this.context.createAnalyser()
          meter.fftSize = 4096
          connect.call(this, meter)
          window.sampleOutput = () => {
            const samples = new Float32Array(meter.fftSize)
            meter.getFloatTimeDomainData(samples)
            return Math.max(...samples.map(Math.abs))
          }
        }
        return result
      }
    })()""")
    press = page.keyboard.press

    def shown(selector, timeout=12000):
        page.locator(selector).first.wait_for(state="visible", timeout=timeout)

    def click(selector):
        page.locator(selector).first.click()

    def shot(name):
        if errors:
            raise AssertionError(errors[:4])
        # Give the game one frame for its new view and the adjacent HUD.
        page.wait_for_timeout(370)
        if name in ("approach", "quay-orbit", "hydrophone", "wreck", "sable", "orchard", "hold", "darkroom"):
            print("Recent Chromium rAF", name, page.evaluate("window.cadence()"))
        if options.capture:
            page.screenshot(path=OUT / (options.capture + "-" + name + ".png"), timeout=15000)
        print(f"{monotonic()-started:5.1f}s  {name}", page.locator("#directive").inner_text()[:80])

    def check():
        assert not errors, errors[:4]
        assert set(requests) == {item[0] for item in FILES.values()}, requests
        expected = requests.count("game/index.html") - int(options.basin_only)
        assert expected == requests.count("viewer/payload/Intrepid.glb"), requests
        assert not page.locator("#fault").inner_text()
        assert page.evaluate("!document.querySelector('#scene').getContext('webgl2').isContextLost()")

    def wait_title():
        page.wait_for_function("document.querySelector('#loader').hidden || document.querySelector('#fault').textContent.length", timeout=65000)
        check()
        shown("#menus button[data-action=start]")
        print("Flight deck ready", page.evaluate("""() => {
          const model = performance.getEntriesByType("resource").find(r => r.name.includes("Intrepid.glb"))
          return {elapsed: Math.round(performance.now()), hullReceived: Math.round(model?.responseEnd || 0)}
        }"""))

    def resume_slot():
        record = page.evaluate("localStorage.getItem('intrepid.dead-reckoning.v1.resume')")
        assert record, "No voyage in the recorder"
        return json.loads(json.loads(record)["state"])

    def audible():
        page.wait_for_function("window.sampleOutput?.() > 0.0001")
        peak = page.evaluate("window.sampleOutput()")
        assert 0 < peak <= 1, peak
        print("Audio peak", round(peak, 4))

    def prologue():
        """Read the actual film plates, pursue a wrong lead and resume at the mast."""
        order = "#basin:not([hidden])"
        def take(cmd):
            click(order + " button[data-tern='" + cmd + "']:enabled")

        def no_overflow():
            widths = page.locator(order).evaluate("e=>[e.scrollWidth,e.clientWidth,e.scrollHeight,e.clientHeight]")
            print("Field console dimensions", widths)
            assert widths[0] <= widths[1] + 1

        if not options.basin_only:
            click("#menus [data-action=basin]")
        shown(order + " [data-tern=ada]")
        take("lin")
        take("tomas")
        page.wait_for_function("""() => [...document.querySelectorAll('#basin img')].length === 5 &&
            [...document.querySelectorAll('#basin img')].every(i => i.complete && i.naturalWidth)""")
        no_overflow()
        shot("tern")
        if options.basin_only:
            page.set_viewport_size({"width": 390, "height": 844})
            no_overflow()
            shot("tern-phone")
            page.set_viewport_size({"width": options.width, "height": round(options.width * 9 / 16)})
        take("launch")
        take("continue")
        click("#basin [data-map=west]")
        take("continue")
        shot("tern-chart")
        no_overflow()
        if options.basin_only:
            page.set_viewport_size({"width": 390, "height": 844})
            no_overflow()
            shot("tern-phone-chart")
            page.set_viewport_size({"width": options.width, "height": round(options.width * 9 / 16)})
        take("relay")
        shot("buffer")
        take("box")
        take("continue")
        shown(order + " [data-tern=echo]")
        if not options.basin_only:
            press("Escape")
            shown("#menus [data-action=basin]")
        page.reload(wait_until="domcontentloaded", timeout=45000)
        if options.basin_only:
            shown(order + " [data-tern=echo]")
            assert requests == ["game/index.html", "game/index.html"], requests
        else:
            wait_title()
            click("#menus [data-action=basin]")
        take("echo")
        take("continue")
        take("camp")
        shown("#basin .tb-camp img")
        shot("camp")
        click("#basin .tb-camp [data-tern=core]")
        take("continue")
        take("fan")
        shot("vanguard")
        take("law")
        shown(order + " .tb-roll")
        shot("roll")
        if page.locator(order + " [data-tern=push]").is_visible():
            take("push")
        evidence = page.locator(order + " .tb-orders [data-tern^=record]")
        if evidence.count():
            no_overflow()
            shot("field-options")
            if options.basin_only:
                page.set_viewport_size({"width": 390, "height": 844})
                no_overflow()
                shot("field-options-phone")
                page.set_viewport_size({"width": options.width, "height": round(options.width * 9 / 16)})
            evidence.first.click()
            assert "empty channel" in page.locator(order + " .tb-main").inner_text().casefold()
            shot("voiceprint")
        take("continue")
        take("splint")
        audible()
        shot("seam")
        take("continue")
        take("sound")
        if page.locator(order + " [data-tern=stand]").is_visible():
            take("stand")
        take("continue")
        take("return")
        take("continue")
        shown(order + " [data-tern=hold]")
        shot("filing")
        take("notes")
        shown(order + " .tb-notes")
        press("Escape")
        take("hold")
        shown(order + " [data-tern=bridge]")
        shot("tern-end")
        if options.basin_only:
            assert not page.evaluate("document.querySelector('#scene').getAttribute('data-engine')")
            take("bridge")
            shown("#actions [data-do=takeoff]", 75000)
            page.locator("#loader").wait_for(state="hidden")
            assert not page.url.endswith("#order-41")
            record = resume_slot()
            assert record["voyage"]["records"]["tern"] and not record["voyage"]["records"]["directive14"]
            assert record["trade"]["credits"] == 900
            listen("avionics", "bearing")
            assert resume_slot()["voyage"]["records"]["bearing"]
        else:
            press("Escape")
            shown("#menus [data-action=start]")
        print("Order 41 complete.")

    def photograph():
        # Use a real download. A nonblank frame is larger than an empty
        # WebGL buffer, even if a browser writes all four channels.
        press("F2")
        shown("#photo [data-lens=save]")
        paused = resume_slot()
        click("#photo [data-lens=grid]")
        width, height = page.viewport_size["width"], page.viewport_size["height"]
        page.mouse.move(width * .48, height * .55)
        page.mouse.down()
        page.mouse.move(width * .76, height * .65, steps=5)
        page.mouse.up()
        page.mouse.wheel(0, -64)
        shot("composing")
        press("h")
        shown("#photo.clean")
        with page.expect_download(timeout=14000) as shutter:
            press("Enter")
        result = shutter.value
        assert result.suggested_filename.endswith(".png")
        plate = result.path().read_bytes()
        assert plate[:8] == b"\x89PNG\r\n\x1a\n"
        expected = page.evaluate("() => { const c = document.getElementById('scene'); return [c.width,c.height] }")
        assert list(unpack(">II", plate[16:24])) == expected
        assert len(plate) > 45000
        if options.capture:
            (OUT / (options.capture + "-plate.png")).write_bytes(plate)
        assert resume_slot()["time"] == paused["time"]
        print("Photograph", expected, len(plate), "bytes", result.suggested_filename)
        press("Escape")
        shown("#actions [data-do=market]")

    def listen(station, plate):
        press("l")
        cut = "#logbook [data-do=station-" + station + "].memory"
        shown(cut + ":enabled")
        if plate == "bearing":
            click("#logbook [data-file='1']")
            shot("whispers")
        click(cut)
        shown("#actions [data-do=station-bay]")
        page.wait_for_timeout(340)
        shot("room-" + plate)
        press("i")
        accept = "#reader .whisper [data-reader=accept]"
        shown(accept + ":disabled")
        shot(plate)
        if plate == "bearing":
            click("#reader [data-reader=node-0]")
            shown(accept + ":disabled")
            if options.basin_only:
                page.set_viewport_size({"width": 390, "height": 844})
                assert page.locator("#reader").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
                shot("bearing-phone")
                page.set_viewport_size({"width": options.width, "height": round(options.width * 9 / 16)})
            click("#reader [data-reader=guide]")
        elif plate == "breath":
            # Work directly from the three instrument traces.
            samples = page.locator("#reader .wp-telemetry").evaluate_all("""rows=>rows.map(row=>
                [...row.querySelectorAll('i')].map(v=>v.classList.contains('on')))""")
            real = [i for i, t in enumerate(samples)
                    if t[:8] == t[8:16] and [False] + t[:7] == t[16:24]]
            assert len(real) == 1
            press(str(1 + (real[0] + 1) % 3))
            shown(accept + ":disabled")
            press(str(real[0] + 1))
        elif plate == "crawler":
            for _ in range(3):
                click("#reader .wp-duct button.goal")
            shown(accept + ":enabled")
            press("Backspace")
            shown(accept + ":disabled")
            press("g")
        elif plate in ("question", "tally"):
            if plate == "tally":
                click("#reader [data-reader=voice-1]")
                shown("#reader [data-speaker='1']")
                click("#reader [data-reader=voice-2]")
                shown("#reader [data-speaker='2']")
            press("g")
            press("Enter")
            shown(accept + ":disabled")
            click("#reader [data-reader=tallySealed]" if plate == "tally" else "#reader [data-reader=listened]")
        shown(accept + ":enabled")
        shot(plate + "-fix")
        click(accept)
        page.locator("#reader").wait_for(state="hidden")
        shown("#actions [data-do=station-bay]")

    def shipboard_watch():
        # Solve the locker with the two references printed on the slips.
        # Deliberately mis-key it once, then enter the correct pair.
        code = ""
        accept = "#reader [data-reader=accept]"
        for where in ("lounge", "bay", "lab"):
            if where == "bay":
                click("#actions [data-do=station-bay]")
                shot("hold")
            elif where == "lab":
                press("l")
                click("#logbook [data-do=station-lab]")
                shot("survey-lab")
            press("i")
            shown(accept)
            if where != "lab":
                code += page.locator("#reader .sample-plate text").nth(1).text_content()
            else:
                assert re.fullmatch(r"\d{4}", code)
                for key in "0000":
                    press(key)
                shown(accept + ":disabled")
                shot("invalid-code")
                for key in code:
                    press(key)
                shown("#reader .playback")
            shown(accept + ":enabled")
            shot("cup-" + where)
            press("Enter")
            page.locator("#reader").wait_for(state="hidden")
        press("Escape")
        shown("#menus [data-action=resume]")
        entries = resume_slot()["voyage"]["records"]
        assert all(entries.get(key) for key in ("ticket", "locker", "ceramic"))
        press("Escape")
        shown("#actions [data-do=station-bay]")

    def arbitration():
        press("l")
        shown("#logbook [data-do=court]")
        click("#logbook [data-do=court]")
        button = "#court .ct-actions button"
        shown(button)
        shot("summons")
        if options.width >= 900:
            page.set_viewport_size({"width": 390, "height": 844})
            assert page.locator("#court").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            shot("court-phone")
            page.set_viewport_size({"width": options.width, "height": round(options.width * 9 / 16)})
        press("1")
        shown("#court [data-do=argue-law]")
        press("Escape")
        shown("#logbook [data-do=court]")
        assert resume_slot()["voyage"]["hearing"]["history"] == ["forensics"]
        click("#logbook [data-do=court]")
        click("#court [data-do=argue-law]")
        shown("#court [data-do=argue-office]")
        shot("objection")
        page.locator(button).filter(has_text="11 minutes after signature").click()
        for i in range(6):
            if page.locator("#court [data-do=argue-carry]").count():
                break
            if not i:
                shot("inquest")
            click(button)
        shown("#court [data-do=argue-carry]")
        shot("verdict")
        before = resume_slot()["trade"]
        click("#court [data-do=argue-carry]")
        shown("#court .ct-actions [data-do=courtReturn]")
        after = resume_slot()
        assert after["voyage"]["hearing"]["origin"] == "orbit"
        assert after["trade"]["credits"] == before["credits"] and after["trade"]["cargo"] == before["cargo"]
        press("Escape")
        shown("#logbook .journal")
        press("Escape")
        shown("#actions [data-do=undock]")
        print("Order 41-C sealed", after["voyage"]["hearing"]["history"])

    def run_voyage(first):
        """The test reads the same orders and map bearings a player sees.

        Each leg can be repeated from a prior recording without granting the
        script access to the simulator. Only the browser's own saves travel.
        """
        bar = "#actions "
        ordinary = bar + "[data-do=walk]"
        assist = bar + "[data-do=assist]"
        main = bar + "button.main[data-do={}]"

        def gone(selector, timeout=25000):
            page.locator(selector).first.wait_for(state="hidden", timeout=timeout)

        def course():
            shown(ordinary, 40000)
            press("t")
            shown(assist)
            page.wait_for_timeout(160)
            if not page.locator(assist + "[aria-pressed=true]").count():
                press("g")
            shown(assist + "[aria-pressed=true]")

        def go(action):
            shown(main.format(action), 130000)
            press("Enter")

        def guide():
            gone(ordinary)
            shown(assist + "[aria-pressed=false]")
            press("g")
            shown(assist + "[aria-pressed=true]")

        def release(action):
            click(bar + "[data-do=" + action + "]")
            gone(ordinary)
            shown(ordinary, 40000)

        def jump():
            course()
            go("jump")
            gone(ordinary)
            shown(ordinary, 30000)

        def walk(site):
            press("n")
            point = page.locator("#fieldmap [data-site=" + site + "]")
            name = point.locator("span").text_content()
            point.click()
            gone("#fieldmap")
            page.wait_for_timeout(240)
            # Follow the local collision-aware route. Retarget with the suit
            # map at each destination, never by injecting player coordinates.
            deadline = monotonic() + 150
            walking = False
            try:
                while monotonic() < deadline:
                    hint, prompt = page.evaluate("""() => [
                        document.querySelector('#instruction').textContent,
                        document.querySelector('#station:not([hidden])')?.textContent || ''
                    ]""")
                    if (site == "lift" and "Board" in prompt) or (site != "lift" and name in prompt):
                        break
                    if not hint.startswith(name):
                        raise AssertionError((site, name, hint, prompt))
                    m = re.search(r"(\d+)° (left|right)", hint)
                    turn = int(m[1]) * (-1 if m[2] == "left" else 1) if m else 110 if "turn around" in hint else 0
                    if abs(turn) >= (9 if site in ("wire", "post", "switchboard", "darkroom", "lift", "notice") else 15):
                        if walking:
                            page.keyboard.up("w")
                            walking = False
                        width, height = page.viewport_size["width"], page.viewport_size["height"]
                        delta = radians(max(-107, min(107, turn))) * max(320, height) / 2.65
                        page.mouse.move(width / 2, height / 2)
                        page.mouse.down()
                        page.mouse.move(width / 2 + delta, height / 2)
                        page.mouse.up()
                        page.wait_for_timeout(140)
                    else:
                        if not walking:
                            page.keyboard.down("w")
                            walking = True
                        page.wait_for_timeout(90)
                else:
                    raise AssertionError((site, "timeout", hint, prompt))
            finally:
                page.keyboard.up("w")
            page.wait_for_timeout(250)

        def inspect(site):
            walk(site)
            shot(site)
            press("i")
            shown("#reader [data-reader=accept]")
            if site in ("resonator", "orchard"):
                for key in ("11122" if site == "resonator" else "22111"):
                    press(key)
            elif site == "switchboard":
                press("1")
                press("Enter")
                shown("#reader [data-reader=accept]:disabled")
                press("3")
            elif site == "wire":
                press("g")
                shown("#reader [data-reader=accept]:disabled")
                press("2")
            elif site == "darkroom":
                shot("exposure")
                for _ in range(11):
                    press("ArrowRight")
            elif page.locator("#reader [data-reader=guide]").is_visible():
                press("g")
            shown("#reader [data-reader=accept]:enabled")
            if site in ("resonator", "lab", "hydrophone", "scope", "post", "switchboard", "wire", "darkroom"):
                shot("console-" + site)
            press("Enter")
            gone("#reader")

        def step_out():
            click(bar + "[data-do=disembark]")
            shown(bar + "[data-do=torch]")

        def board():
            walk("lift")
            press("i")
            shown(ordinary)

        def field(name, sites):
            course()
            go("land")
            guide()
            page.wait_for_timeout(4700)
            shot(name + "-approach")
            shown(main.format("disembark"), 68000)
            shot(name + "-down")
            step_out()
            shot(name + "-walk")
            audible()
            for site in sites:
                inspect(site)
            board()
            release("launch")

        def scan():
            course()
            go("scan")
            # The next contact can also expose a scan button immediately.
            scanning = bar + "[data-do=scan][aria-pressed=true]"
            shown(scanning)
            gone(scanning, 35000)
            page.wait_for_timeout(400)

        def leave_caldera():
            if options.basin and not resume_slot()["voyage"].get("hearing"):
                arbitration()
            press("v")
            release("undock")
            jump()

        def pelagos():
            course()
            go("scoop")
            guide()
            page.wait_for_timeout(5900)
            shot("pelagos")
            press("v")
            shot("pelagos-bridge")
            press("v")
            shown(ordinary, 60000)
            # Take the optional side trip. Docking unloads the contract,
            # while selling speculative cargo is the captain's call.
            press("n")
            click("#nav [data-cmd=local]")
            click("#nav button[data-contact=station]")
            click("#nav [data-cmd=assist]")
            gone("#nav")
            go("dock")
            guide()
            shown(main.format("market"), 65000)
            shot("anchorage")
            if resume_slot()["voyage"].get("hearing", {}).get("origin") == "orbit":
                docket = resume_slot()["voyage"]["hearing"]
                assert docket["received"] == "jovian", docket
                press("l")
                click("#logbook [data-file='1']")
                assert "eleven minutes earlier" in page.locator("#logbook .journal").first.inner_text()
                shot("court-receipt")
                minutes = page.locator("#logbook .minutes")
                minutes.locator("summary").click()
                assert minutes.locator(".finding").count() >= 3
                assert "eleven minutes" in minutes.inner_text().casefold()
                shot("court-record")
                press("Escape")
                shown(main.format("market"))
            press("Enter")
            click("#market [data-cmd=sell][data-id=filters]")
            shot("market-pelagos")
            click("#market [data-cmd=fuelTab]")
            shown("#market [data-cmd=sellFuel]:enabled")
            shot("pier-pelagos")
            before = resume_slot()
            click("#market [data-cmd=sellFuel]")
            after = resume_slot()
            assert after["trade"]["credits"] == before["trade"]["credits"] + 24
            assert after["trade"]["cargo"] == before["trade"]["cargo"]
            assert after["power"]["propellant"] == before["power"]["propellant"] - 50_000
            shot("fuel-sale")
            press("Escape")
            press("Escape")
            shown("#menus [data-action=resume]")
            trade = resume_slot()["trade"]
            assert trade["deliveries"] == 1 and not trade["contract"]
            assert not trade["cargo"]["filters"] and trade["credits"] > 730
            press("Escape")
            if options.basin:
                listen("robot", "crawler")
                listen("avionics", "question")
                assert resume_slot()["voyage"]["records"]["listened"]
                press("c")
                shown("#actions [data-do=undock]")
                press("v")
            release("undock")
            jump()

        def vesper():
            field("vesper", ("mast", "fossil", "resonator"))
            jump()

        def nacre():
            if options.basin:
                press("n")
                click("#nav [data-cmd=local]")
                click("#nav button[data-contact=four]")
                shot("four-plot")
                click("#nav [data-cmd=assist]")
                gone("#nav")
                go("scan")
                shown(bar + "[data-do=watchFour]", 65000)
                shot("four")
                click(bar + "[data-do=watchFour]")
                gone(bar + "[data-do=watchFour]")
                assert resume_slot()["voyage"]["records"]["fourWatch"]
            field("nacre", ("airlock", "quarters", "lab", "recorder"))
            jump()

        def visit_sable():
            tether = bar + "[data-do=tether]"
            plot = bar + "[data-do=selectWreck]"
            if page.locator(plot).count():
                click(plot)
            elif not page.locator(tether).count() and not page.locator(assist + "[aria-pressed=true]").count():
                press("g")
            shown(tether, 110000)
            shot("tether")
            click(tether)
            shown(bar + "[data-do=torch]")
            shot("sable")
            audible()
            for site in ("switchboard", "post", "darkroom", "wire"):
                inspect(site)
                if site == "switchboard":
                    shot("energised")
            press("Escape")
            shown("#menus [data-action=resume]")
            v = resume_slot()["voyage"]
            assert v["wreck"] and v["outside"] and v["records"]["courier"]
            press("Escape")
            board()

        def ring():
            scan()
            shot("relay")
            scan()
            shown(bar + "[data-do=isolate]")
            shot("wreck")
            press("y")
            click(bar + "[data-do=station-engineering]")
            shown(bar + "[data-do=station-bay]")
            shot("workshop")
            press("i")
            shown("#caution")
            page.wait_for_timeout(3300)
            shot("weld")
            gone("#caution", 45000)
            shot("sealed")
            press("c")
            shown(ordinary)
            press("v")
            if options.post:
                visit_sable()
            course()
            shown(main.format("interact"), 120000)
            shot("rescue")
            press("Enter")
            jump()

        def meridian():
            course()
            go("dock")
            guide()
            shown("#menus [data-action=charter]", 62000)
            shot("returned")
            if options.basin:
                assert "inside of my skin" in page.locator("#menus .drm-objective").inner_text()
                assert "four listening" in page.locator("#menus .drm-leg").inner_text().casefold()
            click("#menus [data-action=charter]")
            shown(ordinary)
            press("l")
            click("#logbook [data-file='1']")
            shot("case-file")
            press("Escape")
            if options.basin:
                listen("robot", "tally")
                assert resume_slot()["voyage"]["records"]["tallySealed"]
                press("c")
                shown("#actions [data-do=undock]")
                press("v")
            release("undock")
            jump()

        def belt():
            scan()
            shot("cache")
            jump()

        def estuary():
            field("estuary", ("skiff", "hydrophone", "orchard"))
            course()
            # The course selector remains usable while the ship approaches.
            # Wait for the range and alignment gate instead of using Travel.
            deadline = monotonic() + 112
            while True:
                press("n")
                shown("#nav [data-ui=sector]")
                page.select_option("#nav [data-ui=sector]", "deep")
                launch = page.locator("#nav [data-cmd=depart][data-operation=jump]:enabled")
                if launch.count():
                    launch.click()
                    break
                assert monotonic() < deadline
                press("Escape")
                page.wait_for_timeout(5500)
            gone(ordinary)
            shown(ordinary, 30000)

        def lantern():
            course()
            go("dock")
            guide()
            shown(main.format("market"), 65000)
            press("Enter")
            click("#market [data-cmd=buy][data-id=seeds]")
            press("Escape")
            step_out()
            inspect("scope")
            board()
            press("Escape")
            shown("#menus [data-action=resume]")
            record = resume_slot()
            assert record["charter"] and record["voyage"]["records"]["refuge"]
            assert record["stats"]["rescued"] == 1 and record["stats"]["kills"] == 0
            assert len(record["evidence"]["found"]) == 7 and not record["trade"]["cargo"]["seeds"]
            if options.basin:
                assert record["voyage"]["records"]["tallyHeard"]
            print("Charter complete", record["time"], "s", record["trade"]["credits"], "cr")
            press("Escape")
            press("l")
            click("#logbook [data-file='1']")
            shot("sanctuary")
            press("Escape")

        def postal(port, good, pay, next_good):
            release("undock")
            jump()
            course()
            go("dock")
            guide()
            shown(main.format("market"), 65000)
            if port == "orbit":
                press("Enter")
                click("#market [data-cmd=buy][data-id=optics]")
                press("Escape")
            step_out()
            walk("notice")
            press("Escape")
            shown("#menus [data-action=resume]")
            before = resume_slot()
            assert before["place"] == port and before["trade"]["cargo"][good] == 1
            press("Escape")
            shot("quay-" + port)
            press("i")
            shown("#reader [data-reader=accept]:enabled")
            shot("postal-" + port)
            press("Enter")
            gone("#reader")
            board()
            press("Escape")
            shown("#menus [data-action=resume]")
            record = resume_slot()
            assert record["voyage"]["records"]["mail-" + port] and record["voyage"]["records"]["refuge"]
            assert not record["trade"]["cargo"][good]
            if next_good:
                assert record["trade"]["cargo"][next_good] == 1
            assert record["trade"]["credits"] == before["trade"]["credits"] + pay
            assert record["stats"]["kills"] == 0 and record["stats"]["rescued"] == 1
            print(port, "paid", pay, "cr, balance", record["trade"]["credits"], "cr")
            press("Escape")

        def mail_orbit():
            postal("orbit", "optics", 180, "filters")

        def mail_jovian():
            postal("jovian", "filters", 240, "helium")

        def mail_earth():
            postal("earth", "helium", 280, "tea")

        def mail_deep():
            postal("deep", "tea", 740, "")
            press("l")
            click("#logbook [data-file='1']")
            shot("letter-return")
            click("#logbook [data-do=station-lounge]")
            shown(bar + "[data-do=station-bay]")
            press("i")
            shown("#reader [data-reader=accept]:enabled")
            shot("brass-key")
            press("Enter")
            gone("#reader")
            press("Escape")
            shown("#menus [data-action=resume]")
            assert resume_slot()["voyage"]["records"]["galleyKey"]
            print("Route 17 complete.")

        legs = [leave_caldera, pelagos, vesper, nacre, ring, meridian, belt, estuary, lantern]
        if options.post:
            legs.extend([mail_orbit, mail_jovian, mail_earth, mail_deep])
        start = [leg.__name__ for leg in legs].index(first)
        for leg in legs[start:]:
            shown(ordinary)
            press("Escape")
            shown("#menus [data-action=resume]")
            record = resume_slot()
            print(f'{monotonic()-started:.1f}s  {leg.__name__}', record["place"], record["mission"].get("phase", record["mission"]["title"]))
            if options.capture:
                context.storage_state(path=OUT / (options.capture + "-" + leg.__name__ + ".json"))
            press("Escape")
            shown(ordinary)
            leg()
            if options.hearing and leg == pelagos:
                assert resume_slot()["voyage"]["hearing"]["received"] == "jovian"
                print("The sealed docket reached Pelagos.")
                return
        print("Both expeditions complete.")

    try:
        page.goto(HOME + ("#order-41" if options.basin_only else ""), wait_until="domcontentloaded", timeout=45000)
        if options.basin_only:
            shown("#basin [data-tern=ada]")
            print("Orders ready before flight", page.evaluate("Math.round(performance.now())"), "ms")
            assert requests == ["game/index.html"], requests
            prologue()
            check()
            return
        wait_title()
        print(page.evaluate("""() => {
          const gl = document.querySelector('#scene').getContext('webgl2')
          const ext = gl.getExtension('WEBGL_debug_renderer_info')
          return [navigator.userAgent, ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)]
        }"""))
        if options.resume:
            click("#menus [data-action=continue]")
            run_voyage(options.resume[1])
            check()
            return
        shot("title")
        if options.basin:
            prologue()
            check()
        for mode in ("high", "fast", "balanced"):
            click("#menus [data-action=quality]")
            shown("#menus [data-quality=" + mode + "]")
            if mode == "fast":
                page.wait_for_function("""() => {
                  const c = document.getElementById('scene')
                  return c.width * c.height <= 1280*720
                }""")
        click("#menus [data-action=start]")
        shown("#actions [data-do=takeoff]")
        shot("bridge")
        width, height = page.viewport_size["width"], page.viewport_size["height"]
        for column, panel in [(.28, "#nav .dr-chart"), (.72, "#engineering:not([hidden])")]:
            page.mouse.click(width * column, height * .76)
            shown(panel)
            press("Escape")
            shown("#actions [data-do=takeoff]")
        press("Enter")
        shown("#actions [data-do=assist]")
        press("g")
        shown("#actions [data-do=assist][aria-pressed=true]")
        shot("departure")
        press("n")
        shown("#nav .dr-chart")
        shot("nav")
        press("Escape")
        press("p")
        shown("#engineering:not([hidden])")
        shot("power")
        press("Escape")
        shown("#actions [data-do=dock]", 75000)
        shot("approach")
        press("Enter")
        shown("#actions [data-do=assist][aria-pressed=false]")
        press("g")
        shown("#actions [data-do=market]", 65000)
        shot("dock")
        audible()
        photograph()
        press("Enter")
        shown("#market [data-cmd=cell]")
        click("#market [data-cmd=cell]")
        click("#market [data-cmd=buy][data-id=filters]")
        click("#market [data-cmd=haul]")
        shot("market")
        click("#market [data-cmd=fuelTab]")
        shown("#market [data-cmd=sellFuel]:disabled")
        shot("fuel-pier")
        click("#market [data-cmd=freightTab]")
        press("Escape")
        shown("#actions [data-do=undock]")
        press("Escape")
        shown("#menus [data-action=resume]")
        saved = resume_slot()
        assert saved["trade"]["cell"] and saved["trade"]["cargo"]["filters"] == 1
        assert saved["trade"]["contract"]["to"] == "jovian"
        assert saved["voyage"]["docked"] and saved["place"] == "orbit"
        page.reload(wait_until="domcontentloaded", timeout=45000)
        wait_title()
        click("#menus [data-action=continue]")
        shown("#actions [data-do=undock]")
        press("l")
        shown("#logbook [data-do=station-lounge]")
        shot("restored")
        click("#logbook [data-file='3']")
        shown("#logbook .trade-board table")
        assert page.locator("#logbook [data-port=from]").input_value() == "orbit"
        assert page.locator("#logbook [data-port=to]").input_value() == "jovian"
        shot("markets")
        click("#logbook .trade-route button")
        page.select_option("#logbook [data-port=to]", "deep")
        assert page.locator("#logbook [data-port=from]").input_value() == "jovian"
        assert "+22" in page.locator("#logbook .fuel-line").inner_text()
        click("#logbook [data-do=station-lounge]")
        shown("#actions [data-do=station-bay]")
        shot("lounge")
        if options.voyage:
            shipboard_watch()
            if options.basin:
                listen("avionics", "bearing")
                listen("med", "breath")
        else:
            click("#actions [data-do=station-bay]")
            shot("hold")
        press("c")
        shown("#actions [data-do=undock]")
        shot("chair")
        check()
        print("Passed launch, chart, engineering, dock, freight, reload, walk and return.")
        if options.voyage:
            run_voyage("leave_caldera")
            check()
    except Exception:
        print("Browser errors", errors[:5], file=sys.stderr)
        if not page.is_closed():
            print(page.evaluate("document.body.innerText.slice(0,950)"), file=sys.stderr)
            if options.capture:
                page.screenshot(path=OUT / (options.capture + "-failed.png"))
        raise
    finally:
        context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--width", type=int, default=1280)
    parser.add_argument("--capture", help="Save inspection frames with this prefix")
    parser.add_argument("--basin", action="store_true", help="Carry Order 41 through the voyage")
    parser.add_argument("--basin-only", action="store_true", help="Test Order 41 and the flight handoff")
    parser.add_argument("--voyage", action="store_true", help="Play both expeditions at normal speed")
    parser.add_argument("--post", action="store_true", help="Board Sable and carry Route 17 after Low Water")
    parser.add_argument("--resume", nargs=2, metavar=("CAPTURE", "LEG"), help="Start at a previously recorded leg")
    parser.add_argument("--hearing", action="store_true", help="Fly Tern Basin through the court delivery to Pelagos")
    args = parser.parse_args()
    if args.hearing:
        args.basin = args.voyage = True
    if args.post:
        args.voyage = True
    with sync_playwright() as p:
        chromium = p.chromium.launch(headless=True, chromium_sandbox=True, args=["--num-raster-threads=1"])
        try:
            run(args, chromium)
        finally:
            chromium.close()
