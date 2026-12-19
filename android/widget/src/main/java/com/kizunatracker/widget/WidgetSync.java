package com.kizunatracker.widget;

import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.os.Bundle;
import java.io.IOException;
import java.util.TimeZone;

/** Shared refresh, check-in and paint for every Kizuna home-screen widget. */
final class WidgetSync {
    private WidgetSync() {}

    static void refresh(final Context context, final BroadcastReceiver.PendingResult pending) {
        final TokenStore tokens = new TokenStore(context);
        final PayloadCache cache = new PayloadCache(context);
        final String token = tokens.get();
        WidgetStateReducer.State s = cache.load(token != null);
        renderAll(context, s);
        if (token == null) {
            if (pending != null) pending.finish();
            return;
        }
        final WidgetStateReducer.State start = s;
        WidgetExecutor.run("refresh", pending, new Runnable() {
            @Override public void run() {
                WidgetStateReducer.State next = start;
                try {
                    WidgetApi.Result r = new WidgetApi(context).today(token);
                    if (r.ok()) {
                        next = WidgetStateReducer.reduce(start, WidgetStateReducer.Event.loaded(PayloadParser.parse(r.body)));
                    } else if (r.status == 401) {
                        if (!tokens.clearIf(token)) return;
                        cache.clear();
                        next = WidgetStateReducer.reduce(start, WidgetStateReducer.Event.unauthorized());
                    } else {
                        next = WidgetStateReducer.reduce(start, WidgetStateReducer.Event.offline());
                    }
                } catch (PayloadParser.PayloadException e) {
                    next = WidgetStateReducer.reduce(start, WidgetStateReducer.Event.toggleFailed("", context.getString(R.string.kz_widget_update_app)));
                } catch (IOException e) {
                    next = WidgetStateReducer.reduce(start, WidgetStateReducer.Event.offline());
                }
                finish(context, cache, next);
            }
        });
    }

    static void toggle(final Context context, final String habitId, final BroadcastReceiver.PendingResult pending) {
        final TokenStore tokens = new TokenStore(context);
        final PayloadCache cache = new PayloadCache(context);
        final String token = tokens.get();
        if (habitId == null || token == null) {
            renderAll(context, cache.load(false));
            if (pending != null) pending.finish();
            return;
        }
        final WidgetStateReducer.State start =
                WidgetStateReducer.reduce(cache.load(true), WidgetStateReducer.Event.toggleRequested(habitId));
        cache.save(start);
        renderAll(context, start);
        WidgetExecutor.run(pending, new Runnable() {
            @Override public void run() {
                WidgetStateReducer.State next;
                try {
                    WidgetApi.Result r = new WidgetApi(context).checkin(token, habitId);
                    if (r.ok()) {
                        next = WidgetStateReducer.reduce(start,
                                WidgetStateReducer.Event.toggleOk(habitId, PayloadParser.parseCheckin(r.body)));
                    } else if (r.status == 401) {
                        if (!tokens.clearIf(token)) return;
                        cache.clear();
                        next = WidgetStateReducer.reduce(start, WidgetStateReducer.Event.unauthorized());
                    } else if (r.status == 422) {
                        next = failed(context, start, habitId, R.string.kz_widget_err_open_app);
                    } else if (r.status == 429) {
                        next = failed(context, start, habitId, R.string.kz_widget_err_rate);
                    } else {
                        next = failed(context, start, habitId, R.string.kz_widget_err_toggle);
                    }
                } catch (PayloadParser.PayloadException e) {
                    next = WidgetStateReducer.reduce(start, WidgetStateReducer.Event.toggleOk(habitId, null));
                } catch (IOException e) {
                    next = failed(context, start, habitId, R.string.kz_widget_err_toggle);
                }
                finish(context, cache, next);
            }
        });
    }

    static void renderAll(Context context, WidgetStateReducer.State s) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        String tz = s.payload != null ? s.payload.timeZone : TimeZone.getDefault().getID();
        String today = RolloverClock.localDate(System.currentTimeMillis(), tz);
        paint(context, manager, s, today, KizunaWidgetProvider.class, WidgetRenderer.Face.LIST);
        paint(context, manager, s, today, KizunaProgressWidgetProvider.class, WidgetRenderer.Face.PROGRESS);
        paint(context, manager, s, today, KizunaNextWidgetProvider.class, WidgetRenderer.Face.NEXT);
        paint(context, manager, s, today, KizunaBarWidgetProvider.class, WidgetRenderer.Face.BAR);
    }

    static void cancelRolloverIfIdle(Context context) {
        if (!hasAny(context)) RolloverScheduler.cancel(context);
    }

    private static void paint(
            Context context,
            AppWidgetManager manager,
            WidgetStateReducer.State s,
            String today,
            Class<?> provider,
            WidgetRenderer.Face face) {
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, provider));
        for (int id : ids) {
            int rows = face == WidgetRenderer.Face.NEXT || face == WidgetRenderer.Face.BAR ? 1 : rowsFor(manager, id);
            manager.updateAppWidget(id, WidgetRenderer.build(context, WidgetStateReducer.render(s, rows, today), rows, face));
        }
    }

    private static int rowsFor(AppWidgetManager manager, int id) {
        Bundle opts = manager.getAppWidgetOptions(id);
        int minH = opts == null ? 0 : opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
        int maxH = opts == null ? 0 : opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        return WidgetRenderer.rowsFor(Math.max(minH, maxH));
    }

    private static boolean hasAny(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        return count(manager, context, KizunaWidgetProvider.class)
                + count(manager, context, KizunaProgressWidgetProvider.class)
                + count(manager, context, KizunaNextWidgetProvider.class)
                + count(manager, context, KizunaBarWidgetProvider.class) > 0;
    }

    private static int count(AppWidgetManager manager, Context context, Class<?> provider) {
        return manager.getAppWidgetIds(new ComponentName(context, provider)).length;
    }

    private static WidgetStateReducer.State failed(Context ctx, WidgetStateReducer.State s, String habitId, int msg) {
        return WidgetStateReducer.reduce(s, WidgetStateReducer.Event.toggleFailed(habitId, ctx.getString(msg)));
    }

    private static void finish(Context context, PayloadCache cache, WidgetStateReducer.State s) {
        cache.save(s);
        renderAll(context, s);
        if (s.connected) {
            RolloverScheduler.schedule(context, s.payload != null ? s.payload.timeZone : TimeZone.getDefault().getID());
        }
    }
}
