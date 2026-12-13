package io.breaktide.touchtests;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.ViewGroup;
import android.webkit.WebView;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Exercises the installed application using Android MotionEvents. The small JS
 * expressions only read UI state, layout and local save data. Changes go through
 * the normal Android touch path, including simultaneous pointers and CANCEL.
 */
public final class TouchTest extends Instrumentation {
    private Activity activity;
    private WebView web;
    private String mode;
    private int scale;
    private long downTime;
    private int passed;

    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        mode = args.getString("mode", "touch");
        scale = Integer.parseInt(args.getString("scale","32"));
        start();
    }

    private void report(String key, String value) {
        Bundle b = new Bundle();
        b.putString(key, value);
        sendStatus(1,b);
    }
    private void check(boolean ok, String label) {
        if (!ok) throw new AssertionError(label);
        passed++;
        report("checked",label);
    }
    private String read(String expression) throws Exception {
        ArrayBlockingQueue<String> output = new ArrayBlockingQueue<>(1);
        runOnMainSync(() -> web.evaluateJavascript(expression, value -> output.offer(value == null ? "null" : value)));
        String out = output.poll(15,TimeUnit.SECONDS);
        if (out == null) throw new AssertionError("No response from WebView");
        return out;
    }
    private static String button(String action) {
        return "[data-do=\""+action+"\"]";
    }
    private static String pad(String name) {
        return "#hud [data-pad=\""+name+"\"]";
    }
    private static final class Point {
        final float x, y, width;
        Point(float x, float y, float width) { this.x=x; this.y=y; this.width=width; }
        Point shift(float dx,float dy) { return new Point(x+dx*width,y+dy*width,width); }
    }
    private Point center(String selector) throws Exception {
        long until = SystemClock.uptimeMillis()+22000;
        String js = "(()=>{const candidates=[...document.querySelectorAll("+JSONObject.quote(selector)+")].reverse();"
            +"for(const e of candidates){const b=e.getBoundingClientRect();let x=b.left+b.width/2,y=b.top+b.height/2;"
            +"if(b.width && b.height && e.contains(document.elementFromPoint(x,y)))"
            +"return [x/innerWidth,y/innerHeight,b.width/innerWidth]}return null})()";
        while (SystemClock.uptimeMillis() < until) {
            String s = read(js);
            if (!s.equals("null")) {
                JSONArray v = new JSONArray(s);
                int[] offset = new int[2];
                runOnMainSync(()->web.getLocationInWindow(offset));
                return new Point(offset[0]+(float)(v.getDouble(0)*web.getWidth()),offset[1]+(float)(v.getDouble(1)*web.getHeight()),(float)(v.getDouble(2)*web.getWidth()));
            }
            SystemClock.sleep(110);
        }
        throw new AssertionError("Not hittable: "+selector+" / "+read("document.body.innerText.slice(0,150)"));
    }
    private void gesture(int action, Point... values) {
        runOnMainSync(() -> {
            int n=values.length;
            MotionEvent.PointerProperties[] ids = new MotionEvent.PointerProperties[n];
            MotionEvent.PointerCoords[] coords = new MotionEvent.PointerCoords[n];
            for (int i=0;i<n;i++) {
                ids[i]=new MotionEvent.PointerProperties();
                ids[i].id=i;
                ids[i].toolType=MotionEvent.TOOL_TYPE_FINGER;
                coords[i]=new MotionEvent.PointerCoords();
                coords[i].x=values[i].x;
                coords[i].y=values[i].y;
                coords[i].pressure=1f;
                coords[i].size=0.08f;
            }
            long now=SystemClock.uptimeMillis();
            if (action==MotionEvent.ACTION_DOWN) downTime=now;
            int kind=action;
            if(action==MotionEvent.ACTION_POINTER_DOWN || action==MotionEvent.ACTION_POINTER_UP)
                kind|=(n-1)<<MotionEvent.ACTION_POINTER_INDEX_SHIFT;
            MotionEvent event=MotionEvent.obtain(downTime,now,kind,n,ids,coords,0,0,1,1,0,0,InputDevice.SOURCE_TOUCHSCREEN,0);
            try { activity.dispatchTouchEvent(event); } finally { event.recycle(); }
        });
        SystemClock.sleep(52);
    }
    private void tap(String selector) throws Exception {
        Point at=center(selector);
        gesture(MotionEvent.ACTION_DOWN,at);
        gesture(MotionEvent.ACTION_UP,at);
        SystemClock.sleep(190);
    }
    private void press(String action) throws Exception { tap(button(action)); }
    private void back() {
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        SystemClock.sleep(450);
    }
    private void ensure(String predicate, String label) throws Exception {
        long limit = SystemClock.uptimeMillis()+5000;
        while (SystemClock.uptimeMillis()<limit) {
            if ("true".equals(read("!!("+predicate+")"))) { check(true,label); return; }
            SystemClock.sleep(130);
        }
        throw new AssertionError(label+" / "+read("document.body.innerText.slice(-240)"));
    }
    private void swipe(Point from, Point to) {
        gesture(MotionEvent.ACTION_DOWN,from);
        for (int i=1;i<=6;i++) gesture(MotionEvent.ACTION_MOVE,
            new Point(from.x+(to.x-from.x)*i/6,from.y+(to.y-from.y)*i/6,from.width));
        gesture(MotionEvent.ACTION_UP,to);
        SystemClock.sleep(190);
    }
    private void setRange(String id, float fraction) throws Exception {
        Point bar=center(id);
        Point at=bar.shift(fraction-.5f,0);
        gesture(MotionEvent.ACTION_DOWN,at);
        gesture(MotionEvent.ACTION_UP,at);
        SystemClock.sleep(180);
    }
    private void snapshot(String name) {
        SystemClock.sleep(220);
        photo(name);
        SystemClock.sleep(580);
    }
    private JSONObject savedFire() throws Exception {
        return new JSONObject(read("JSON.parse(localStorage.getItem('breaktide.controls.touch.v1')).fire"));
    }
    private void layout() throws Exception {
        center(button("start"));
        press("settings");
        press("touch-layout");
        String fire=".touch-editor [data-pad=fire]";
        Point from=center(fire);
        snapshot("editor");
        swipe(from,from.shift(-2.58f,-.34f));
        ensure("document.querySelector('.touch-editor [data-pad=fire]').getAttribute('aria-pressed')==='true'","Drag selects the fire button");
        Point moved=center(fire);
        check(Math.abs(moved.x-from.x)>.5*from.width && Math.abs(moved.y-from.y)>.1*from.width,"Dragging changes both coordinates");
        setRange("#touch-size",.63f);
        setRange("#touch-opacity",.42f);
        Point resized=center(fire);
        check(resized.width>1.08*from.width,"Size slider enlarges the button");
        ensure("Number(getComputedStyle(document.querySelector('.touch-editor [data-pad=fire]')).opacity)<.65","Opacity slider changes the preview");
        snapshot("edited");
        tap("[data-edit=save]");
        ensure("!document.querySelector('.touch-editor')","Saving exits the editor");
        JSONObject edited=savedFire();
        record("layout",edited);
        check(edited.getDouble("size")>108 && edited.getDouble("opacity")<65,"Both sliders written to local storage");
        // Close through the game's Back handler. Instrumentation.finish()
        // otherwise kills the WebView process before DOM storage can flush.
        back();
        ensure("document.querySelector('#modal').hidden","Back closes settings after saving");
        SystemClock.sleep(1800);
    }
    private void restore() throws Exception {
        center(button("start"));
        JSONObject saved=savedFire();
        check(saved.getDouble("size")>108 && saved.getDouble("opacity")<65,"Layout persisted across process restart");
        press("start");
        center("#fire");
        String live="document.querySelector('#fire')";
        String liveSize="("+live+".getBoundingClientRect().width)";
        ensure("Math.abs(Number(getComputedStyle("+live+").opacity)-"+saved.getDouble("opacity")+"/100)<.015","Saved opacity applied in battle");
        ensure("Math.abs(parseFloat("+live+".style.left)/"+live+".parentNode.clientWidth*100-"+saved.getDouble("x")+")<.25 && "
                +"Math.abs(parseFloat("+live+".style.top)/"+live+".parentNode.clientHeight*100-"+saved.getDouble("y")+")<.25","Saved position applied in battle");
        double editedWidth=Double.parseDouble(read(liveSize));
        snapshot("applied");
        back();
        ensure("document.querySelector('.pause-status')","Android Back pauses gameplay");
        tap("#modal "+button("settings"));
        press("touch-layout");
        tap("[data-edit=reset]");
        tap("[data-edit=confirm]");
        snapshot("defaults");
        tap("[data-edit=save]");
        ensure("!document.querySelector('.touch-editor')","Saving the reset exits the editor");
        JSONObject defaults=savedFire();
        record("defaults",defaults);
        check(defaults.getInt("size")==100 && defaults.getDouble("opacity")>65 && Math.abs(defaults.getDouble("x")-saved.getDouble("x"))>1,
            "Restored position, size and opacity");
        back();
        ensure("document.querySelector('.pause-status')","Back returns to pause after in-game reset");
        press("resume");
        ensure(liveSize+"<"+(editedWidth*.95),"Restored size applied immediately");
        snapshot("resumed");
        SystemClock.sleep(1050);
    }
    private void controls() throws Exception {
        center(button("start"));
        press("scenario:extract");
        press("start");
        center("#move-stick");
        SystemClock.sleep(520);
        String bounds=read("(()=>{const all=[...document.querySelectorAll('#hud [data-pad]')];"
            +"return {count:all.length,blocked:all.filter(el=>{const b=el.getBoundingClientRect();"
            +"return b.left<-.1||b.top<-.1||b.right>innerWidth+.1||b.bottom>innerHeight+.1||!el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))"
            +"}).map(el=>el.dataset.pad)}})()");
        report("touchBounds",bounds);
        JSONObject frame=new JSONObject(bounds);
        check(frame.getInt("count")>=25 && frame.getJSONArray("blocked").length()==0,"All default button centres visible and tappable");
        snapshot("harbour");
        for (String name:new String[]{"quiet","crouch","prone"}) {
            tap(pad(name));
            ensure("document.querySelector('#hud [data-pad="+name+"]').classList.contains('on')",name+" toggles on");
            tap(pad(name));
            ensure("!document.querySelector('#hud [data-pad="+name+"]').classList.contains('on')",name+" toggles off");
        }
        tap(pad("mark"));
        ensure("!document.querySelector('#pin').hidden","Quick mark creates a navigation target");
        tap(pad("map"));
        center("#tactical-map");
        press("nav:supply");
        snapshot("map");
        back();
        ensure("document.querySelector('#modal').hidden","Back exits map");
        tap(pad("charge"));
        Point charge=center(pad("charge"));
        gesture(MotionEvent.ACTION_DOWN,charge);
        SystemClock.sleep(740);
        gesture(MotionEvent.ACTION_UP,charge);
        center(button("use-cell:1"));
        snapshot("cell");
        press("use-cell:1");
        check(read("document.querySelector('#message').textContent").contains("高能"),"Long press selects high-energy cell");
        tap(pad("more"));
        ensure("document.querySelector('#modal .touch-extra')","Extended controls open");
        snapshot("more");
        press("devices");
        center(button("toggle-device:lamp"));
        press("toggle-device:lamp");
        ensure("document.querySelector('[data-do=\"toggle-device:lamp\"]').getAttribute('aria-pressed')==='true'","Light toggle responds");
        press("resume");
        tap(pad("wheel"));
        center(button("use-pack:0"));
        snapshot("wheel");
        back();
        tap(pad("bag"));
        ensure("document.querySelector('#modal').innerText.includes('背包')","Backpack opens");
        back();
        tap(pad("melee"));
        ensure("document.querySelector('#device').textContent.includes('能量环')","Melee slot applied");
        tap(pad("other"));
        ensure("document.querySelector('#device').textContent.includes('流萤')","Special slot applied");
        tap(pad("primary"));
        int before=hud().getInt("energy");
        SystemClock.sleep(340);
        tap(pad("leftFire"));
        check(hud().getInt("energy")<before,"Left action button consumes energy");
        tap(pad("tool1"));
        tap(pad("tool2"));
        ensure("document.querySelector('#hud [data-pad=tool1]').classList.contains('cooling')","First tactical slot enters cooldown");
        ensure("document.querySelector('#hud [data-pad=tool2]').classList.contains('cooling')","Second tactical slot enters cooldown");
        snapshot("tools");
    }
    private void moveUntil(String predicate, String label, long timeout) throws Exception {
        Point stick=center("#move-stick"), forward=stick.shift(0,-.41f);
        gesture(MotionEvent.ACTION_DOWN,stick);
        gesture(MotionEvent.ACTION_MOVE,forward);
        boolean reached=false;
        try {
            long end=SystemClock.uptimeMillis()+timeout;
            while (SystemClock.uptimeMillis()<end) {
                if ("true".equals(read("!!("+predicate+")"))) { reached=true; break; }
                if (hud().optBoolean("report")) break;
                SystemClock.sleep(65);
            }
        } finally {
            gesture(MotionEvent.ACTION_UP,forward);
        }
        check(reached,label);
    }
    private void extract() throws Exception {
        center(button("start"));
        press("scenario:extract");
        press("map-select");
        press("mode:normal");
        press("escort:crew");
        press("strength:regular");
        tap("#modal "+button("close"));
        press("start");
        center("#move-stick");
        SystemClock.sleep(480);
        moveUntil("!document.querySelector('#pickup').hidden","Walked to a cache using the joystick",9000);
        snapshot("cache");
        tap(pad("pick"));
        ensure("document.querySelector('#hud [data-pad=bag] b').textContent.startsWith('1/')","Item added to backpack");
        tap(pad("map"));
        press("nav:exit");
        snapshot("route");
        back();
        ensure("!document.querySelector('#pin').hidden","Map route retained after Android Back");
        moveUntil("!document.querySelector('#evac').hidden && document.querySelector('#evac strong').textContent.includes('留在圈内')",
            "Reached extraction zone while carrying the item",40000);
        snapshot("evacuation");
        long limit=SystemClock.uptimeMillis()+19000;
        while (!hud().optBoolean("report") && SystemClock.uptimeMillis()<limit) SystemClock.sleep(250);
        String result=read("document.querySelector('.report')?.innerText");
        report("result",result);
        check(result.contains("撤离成功") && result.contains("三人小队"),"Three-person extraction completed");
        snapshot("result");
        press("page:warehouse");
        ensure("document.body.innerText.includes('工业硬盘')","Recovered item appears in the warehouse");
        snapshot("warehouse");
        // Leave time for the WebView's asynchronous DOM storage write before
        // Android ends the whole process at the end of the instrumentation.
        SystemClock.sleep(2100);
    }

    private JSONObject hud() throws Exception {
        String s=read("(()=>{const el=s=>document.querySelector(s),text=s=>el(s)?.textContent||'',"
           +"has=(s,c)=>el(s)?.classList.contains(c)||false;"
           +"return {clock:text('#clock b'),direction:parseInt(text('#direction').slice(-3)),"
           +"energy:Number(text('#charge b')),device:text('#device'),"
           +"stick:has('#move-stick','running'),fire:has('#fire','held'),zoom:has('#focus','held'),"
           +"skill:has('[data-pad=skill]','on')||has('[data-pad=skill]','cooling'),"
           +"down:!el('#rejoin')?.hidden,stats:text('#stats-meter'),hp:Number(text('#hp')),"
           +"objective:text('#objective'),phase:text('#zones').slice(0,50),"
           +"role:text('#local-role'),report:!!el('.report'),pause:!!el('.pause-status')}})()");
        return new JSONObject(s);
    }
    private void photo(String tag) { report("picture",mode+"-"+scale+"-"+tag); }
    private void record(String tag,JSONObject state) throws Exception {
        state.put("tag",tag);
        report("sample",state.toString());
    }
    private void profile() throws Exception {
        center(button("start"));
        SystemClock.sleep(680);
        String saved = read("(()=>{const p=JSON.parse(localStorage.getItem('breaktide.profile.1'));"
            +"return [p.credits,p.role,p.loadout,p.unlocked,p.warehouse,p.history,p.presets,p.sorties,p.successes,p.earned,p.matches,p.wins,p.points]})()");
        check(new JSONArray(saved).length()==13, "Existing local profile is readable");
        report("warehouseCount", String.valueOf(new JSONArray(saved).getJSONArray(4).length()));
        byte[] bytes = MessageDigest.getInstance("SHA-256").digest(saved.getBytes(StandardCharsets.UTF_8));
        StringBuilder digest = new StringBuilder();
        for (byte b : bytes) digest.append(String.format("%02x",b & 255));
        report("progressSha256", digest.toString());
        report("viewport", read("[innerWidth,innerHeight,devicePixelRatio]"));
        check("true".equals(read("innerWidth > innerHeight")), "Landscape display");
        String installed=activity.getPackageManager().getPackageInfo(activity.getPackageName(),0).versionName;
        report("version",installed);
        photo("lobby-"+installed.replace('.','-'));
        SystemClock.sleep(700);
    }
    private void prepare() throws Exception {
        center(button("start"));
        press("settings");
        String on=read("document.querySelector('[data-do=\"metrics\"]').getAttribute('aria-checked')");
        if (!"\"true\"".equals(on)) press("metrics");
        // X on small screens and the confirmation button use the same action.
        tap("#modal [data-do=\"close\"]");
        press("scenario:rush");
        press("map-select");
        press("team:0");
        press("scale:"+scale);
        press("strength:regular");
        tap("#modal [data-do=\"close\"]");
        long start=SystemClock.uptimeMillis();
        press("start");
        photo("loading");
        center("#move-stick");
        report("launchMs",String.valueOf(SystemClock.uptimeMillis()-start));
        SystemClock.sleep(550);
        check("true".equals(read("document.querySelector('#hud').classList.contains('touch')")),"Touch HUD enabled");
    }
    private void fingers() throws Exception {
        Point stick=center("#move-stick"), forward=stick.shift(0,-0.4f);
        Point fire=center("#fire"), zoom=center("#focus"), turned=fire.shift(-0.72f,-0.06f);
        JSONObject before=hud();
        record("initial",before);
        gesture(MotionEvent.ACTION_DOWN,stick);
        gesture(MotionEvent.ACTION_MOVE,forward);
        gesture(MotionEvent.ACTION_POINTER_DOWN,forward,fire);
        gesture(MotionEvent.ACTION_POINTER_DOWN,forward,fire,zoom);
        gesture(MotionEvent.ACTION_MOVE,forward,turned,zoom);
        SystemClock.sleep(380);
        JSONObject held=hud();
        record("three",held);
        check(held.getBoolean("stick") && held.getBoolean("fire") && held.getBoolean("zoom"),"Three controls held simultaneously");
        check(held.getInt("energy")<before.getInt("energy"),"Energy decreases while moving");
        check(held.getInt("direction")!=before.getInt("direction"),"Dragging a held control rotates the view");
        photo("held");
        gesture(MotionEvent.ACTION_POINTER_UP,forward,turned,zoom);
        gesture(MotionEvent.ACTION_POINTER_UP,forward,turned);
        SystemClock.sleep(190);
        JSONObject single=hud();
        record("single",single);
        check(single.getBoolean("stick") && !single.getBoolean("fire") && !single.getBoolean("zoom"),"Only the movement pointer remains");
        gesture(MotionEvent.ACTION_POINTER_DOWN,forward,fire);
        gesture(MotionEvent.ACTION_CANCEL,forward,fire);
        SystemClock.sleep(370);
        JSONObject after=hud();
        record("cancel",after);
        check(!after.getBoolean("stick")&&!after.getBoolean("fire")&&!after.getBoolean("zoom"),"Interrupted gesture releases every control");
        SystemClock.sleep(580);
        check(after.getDouble("energy")==hud().getDouble("energy"),"No automatic pulses after cancel");
        tap("[data-pad=backup]");
        check(!hud().getString("device").equals(before.getString("device")),"Switch button responds after cancel");
        tap("[data-pad=skill]");
        check(hud().getBoolean("skill"),"Role ability is usable after interruption");
        tap("[data-pad=pause]");
        JSONObject paused=hud();
        record("pause",paused);
        check(paused.getBoolean("pause"),"Pause panel opens");
        SystemClock.sleep(1250);
        check(hud().getString("clock").equals(paused.getString("clock")),"Match clock freezes");
        press("resume");
        SystemClock.sleep(1350);
        JSONObject resumed=hud();
        record("resume",resumed);
        check(!resumed.getBoolean("pause") && !resumed.getBoolean("stick") && !resumed.getBoolean("fire")
            && !resumed.getBoolean("zoom") && !resumed.getString("clock").equals(paused.getString("clock")),"Clock resumes with no held controls");
        photo("resume");
        SystemClock.sleep(920);
    }
    private void action() throws Exception {
        Point stick=center("#move-stick"), forward=stick.shift(0,-0.4f);
        Point fire=center("#fire");
        int samples=0;
        long deadline=SystemClock.uptimeMillis()+50000;
        // Use the same action sequence on each deployment and keep every
        // reading in the log. Include only live frames in the FPS summary.
        while(samples<12 && SystemClock.uptimeMillis()<deadline) {
            if(hud().getBoolean("down")) {
                SystemClock.sleep(600);
                continue;
            }
            gesture(MotionEvent.ACTION_DOWN,stick);
            gesture(MotionEvent.ACTION_MOVE,forward);
            Point hold=forward;
            for(int i=0;i<12 && samples<12;i++) {
                SystemClock.sleep(1030);
                JSONObject state=hud();
                if(state.getBoolean("down")){
                    record("down-"+samples,state);
                    break;
                }
                if(state.getString("stats").contains("FPS")) {
                    record("action-"+samples,state);
                    if(samples==0||samples==2||samples==4||samples==8||samples==11)photo("view-"+samples);
                    samples++;
                }
                if(i==1){
                    gesture(MotionEvent.ACTION_UP,hold);
                    hold=fire;
                    gesture(MotionEvent.ACTION_DOWN,hold);
                }
                if(i==5){
                    gesture(MotionEvent.ACTION_UP,hold);
                    hold=null;
                }
            }
            if(hold!=null)gesture(MotionEvent.ACTION_UP,hold);
        }
        check(samples==12,"Twelve live frame samples");
        SystemClock.sleep(920);
    }
    private void match() throws Exception {
        String lobbyRole=hud().getString("role");
        tap("[data-pad=pause]");
        tap("#modal [data-do=\"deploy\"]");
        final String next=lobbyRole.equals("磐石")?"bolt":"warden";
        press("deploy-role:"+next);
        photo("kit");
        SystemClock.sleep(600);
        press("deploy-confirm");
        check(lobbyRole.equals(hud().getString("role")),"Current role retained on confirmation");
        Point stick=center("#move-stick"), forward=stick.shift(0,-0.4f), fire=center("#fire"), held=null;
        long limit=SystemClock.uptimeMillis()+365000;
        int count=0,life=0;
        String lastGoal="";
        boolean switched=false;
        while(SystemClock.uptimeMillis()<limit){
            JSONObject s=hud();
            if(s.getBoolean("report"))break;
            record("tick-"+count++,s);
            if(s.getBoolean("down")){
                if(held!=null)gesture(MotionEvent.ACTION_UP,held);
                held=null;
                life=0;
            }else {
                if(!switched && !s.getString("role").equals(lobbyRole)){
                    switched=true;
                    photo("changed");
                }
                if(life==0){
                    gesture(MotionEvent.ACTION_DOWN,stick);
                    gesture(MotionEvent.ACTION_MOVE,forward);
                    held=forward;
                }else if(life==3){
                    gesture(MotionEvent.ACTION_UP,held);
                    gesture(MotionEvent.ACTION_DOWN,fire);
                    held=fire;
                }else if(life==7){
                    gesture(MotionEvent.ACTION_UP,held);
                    held=null;
                }
                life++;
                if(!s.getString("objective").equals(lastGoal)){
                    lastGoal=s.getString("objective");
                    photo("phase-"+count);
                }
            }
            SystemClock.sleep(1020);
        }
        check(hud().getBoolean("report"),"Reached the natural result screen");
        String result=read("document.querySelector('.report').innerText");
        report("result",result);
        check(result.contains("奖励已入账"),"Full match credited");
        photo("result");
        SystemClock.sleep(1150);
        press("page:lobby");
        center(button("start"));
        check(read("document.body.innerText").contains(lobbyRole),"Lobby operator restored");
        report("changed",String.valueOf(switched));
        photo("home");
        SystemClock.sleep(1100);
    }
    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            Intent play=new Intent(Intent.ACTION_MAIN);
            play.setClassName("io.breaktide.offline","io.breaktide.offline.MainActivity");
            play.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity=startActivitySync(play);
            runOnMainSync(()->web=(WebView)((ViewGroup)activity.findViewById(android.R.id.content)).getChildAt(0));
            if ("profile".equals(mode)) profile();
            else if ("layout".equals(mode)) layout();
            else if ("restore".equals(mode)) restore();
            else if ("controls".equals(mode)) controls();
            else if ("extract".equals(mode)) extract();
            else {
                prepare();
                if ("action".equals(mode))action();
                else if ("match".equals(mode))match();
                else fingers();
            }
            report.putString("summary",mode+" PASS "+passed);
            finish(Activity.RESULT_OK,report);
        } catch(Throwable error) {
            photo("failure");
            SystemClock.sleep(920);
            report.putString("error", android.util.Log.getStackTraceString(error));
            finish(Activity.RESULT_CANCELED,report);
        }
    }
}
