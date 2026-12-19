package com.kizunatracker.widget;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

/** RenderModel -> RemoteViews. All the decisions were made by WidgetStateReducer; this only paints. */
final class WidgetRenderer {
    enum Face { LIST, PROGRESS, NEXT, BAR }

    private static final int FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
    private static final int[] ROW = {R.id.kz_row0, R.id.kz_row1, R.id.kz_row2, R.id.kz_row3};
    private static final int[] CHECK = {R.id.kz_check0, R.id.kz_check1, R.id.kz_check2, R.id.kz_check3};
    private static final int[] NAME = {R.id.kz_name0, R.id.kz_name1, R.id.kz_name2, R.id.kz_name3};
    private static final int[] ACTION = {R.id.kz_action0, R.id.kz_action1, R.id.kz_action2, R.id.kz_action3};

    private WidgetRenderer() {}

    /** How many habit rows fit. Launchers report the current size in dp. */
    static int rowsFor(int heightDp) {
        if (heightDp <= 0) return 4;
        if (heightDp < 140) return 2;
        if (heightDp < 175) return 3;
        return 4;
    }

    static RemoteViews build(Context ctx, RenderModel m, int maxRows) {
        return build(ctx, m, maxRows, Face.LIST);
    }

    static RemoteViews build(Context ctx, RenderModel m, int maxRows, Face face) {
        switch (m.kind) {
            case UNCONNECTED: return message(ctx, R.layout.kz_widget_unconnected, setupIntent(ctx));
            case LOADING: return simple(ctx, R.layout.kz_widget_loading, openIntent(ctx, "/", 1));
            case OFFLINE_EMPTY: {
                RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.kz_widget_loading);
                v.setTextViewText(R.id.kz_loading_text, ctx.getString(R.string.kz_widget_offline_empty));
                v.setOnClickPendingIntent(R.id.kz_root, refreshIntent(ctx));
                return v;
            }
            case ALL_DONE:
            case EMPTY:
                return done(ctx, m);
            default:
                if (face == Face.PROGRESS) return progress(ctx, m);
                if (face == Face.NEXT) return next(ctx, m);
                if (face == Face.BAR) return bar(ctx, m);
                return list(ctx, m, maxRows);
        }
    }

    private static RemoteViews simple(Context ctx, int layout, PendingIntent click) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), layout);
        v.setOnClickPendingIntent(R.id.kz_root, click);
        return v;
    }

    private static RemoteViews message(Context ctx, int layout, PendingIntent click) {
        return simple(ctx, layout, click);
    }

    private static RemoteViews list(Context ctx, RenderModel m, int maxRows) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.kz_widget);
        v.setOnClickPendingIntent(R.id.kz_header, headerIntent(ctx));
        paintCount(ctx, v, m.done, m.total);
        paintProgress(v, m.done, m.total);

        String status = m.error != null ? m.error : (m.stale ? ctx.getString(R.string.kz_widget_stale) : null);
        v.setViewVisibility(R.id.kz_status, status == null ? View.GONE : View.VISIBLE);
        if (status != null) v.setTextViewText(R.id.kz_status, status);

        for (int i = 0; i < ROW.length; i++) {
            if (i >= maxRows || i >= m.rows.size()) {
                v.setViewVisibility(ROW[i], View.GONE);
                continue;
            }
            RenderModel.Row r = m.rows.get(i);
            v.setViewVisibility(ROW[i], View.VISIBLE);
            v.setTextViewText(NAME[i], r.name);
            v.setImageViewResource(CHECK[i], r.checked ? R.drawable.kz_check_done : R.drawable.kz_check_empty);
            String label = actionLabel(ctx, r);
            v.setViewVisibility(ACTION[i], label == null ? View.GONE : View.VISIBLE);
            if (label != null) v.setTextViewText(ACTION[i], label);
            v.setOnClickPendingIntent(ROW[i], r.showCheckbox && !r.checked ? toggleIntent(ctx, r.id) : openIntent(ctx, "/", 10 + i));
        }

        String footer = m.moreCount > 0 ? ctx.getString(R.string.kz_widget_more, m.moreCount) : null;
        v.setViewVisibility(R.id.kz_footer, footer == null ? View.GONE : View.VISIBLE);
        if (footer != null) {
            v.setTextViewText(R.id.kz_footer, footer);
            v.setOnClickPendingIntent(R.id.kz_footer, openIntent(ctx, "/", 20));
        }
        return v;
    }

    private static RemoteViews progress(Context ctx, RenderModel m) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.kz_widget_progress);
        v.setOnClickPendingIntent(R.id.kz_root, openIntent(ctx, "/", 30));
        v.setTextViewText(R.id.kz_progress_done, String.valueOf(m.done));
        v.setTextViewText(R.id.kz_progress_total, ctx.getString(R.string.kz_widget_progress_total, m.total));
        paintProgress(v, m.done, m.total);
        String status = m.error != null ? m.error : (m.stale ? ctx.getString(R.string.kz_widget_stale) : null);
        v.setViewVisibility(R.id.kz_status, status == null ? View.GONE : View.VISIBLE);
        if (status != null) v.setTextViewText(R.id.kz_status, status);
        return v;
    }

    private static RemoteViews next(Context ctx, RenderModel m) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.kz_widget_next);
        if (m.rows.isEmpty()) {
            v.setTextViewText(R.id.kz_next_name, ctx.getString(R.string.kz_widget_loading));
            v.setOnClickPendingIntent(R.id.kz_root, openIntent(ctx, "/", 40));
            return v;
        }
        RenderModel.Row r = m.rows.get(0);
        v.setTextViewText(R.id.kz_next_name, r.name);
        v.setImageViewResource(R.id.kz_next_check, r.checked ? R.drawable.kz_check_done : R.drawable.kz_check_empty);
        String label = actionLabel(ctx, r);
        v.setViewVisibility(R.id.kz_next_action, label == null ? View.GONE : View.VISIBLE);
        if (label != null) v.setTextViewText(R.id.kz_next_action, label);
        String more = m.moreCount > 0 ? ctx.getString(R.string.kz_widget_more, m.moreCount) : ctx.getString(R.string.kz_widget_count, m.done, m.total);
        v.setTextViewText(R.id.kz_next_more, more);
        PendingIntent tap = r.showCheckbox && !r.checked ? toggleIntent(ctx, r.id) : openIntent(ctx, "/", 41);
        v.setOnClickPendingIntent(R.id.kz_root, tap);
        v.setOnClickPendingIntent(R.id.kz_next_more, openIntent(ctx, "/", 42));
        return v;
    }

    private static RemoteViews bar(Context ctx, RenderModel m) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.kz_widget_bar);
        v.setTextViewText(R.id.kz_bar_count, ctx.getString(R.string.kz_widget_count, m.done, m.total));
        paintProgress(v, m.done, m.total);
        if (m.rows.isEmpty()) {
            v.setOnClickPendingIntent(R.id.kz_root, openIntent(ctx, "/", 50));
            return v;
        }
        RenderModel.Row r = m.rows.get(0);
        v.setTextViewText(R.id.kz_bar_name, r.name);
        v.setImageViewResource(R.id.kz_bar_check, r.checked ? R.drawable.kz_check_done : R.drawable.kz_check_empty);
        String label = actionLabel(ctx, r);
        v.setViewVisibility(R.id.kz_bar_action, label == null ? View.GONE : View.VISIBLE);
        if (label != null) v.setTextViewText(R.id.kz_bar_action, label);
        PendingIntent tap = r.showCheckbox && !r.checked ? toggleIntent(ctx, r.id) : openIntent(ctx, "/", 51);
        v.setOnClickPendingIntent(R.id.kz_root, openIntent(ctx, "/", 50));
        v.setOnClickPendingIntent(R.id.kz_bar_row, tap);
        return v;
    }

    private static RemoteViews done(Context ctx, RenderModel m) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.kz_widget_done);
        v.setOnClickPendingIntent(R.id.kz_root, openIntent(ctx, "/", 1));
        paintCount(ctx, v, m.done, m.total);
        boolean empty = m.kind == RenderModel.Kind.EMPTY;
        v.setViewVisibility(R.id.kz_done_mark, empty ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.kz_done_text, ctx.getString(empty ? R.string.kz_widget_empty : R.string.kz_widget_all_done));
        v.setTextViewText(R.id.kz_done_hint, ctx.getString(empty ? R.string.kz_widget_empty_hint : R.string.kz_widget_all_done_hint));
        return v;
    }

    private static void paintCount(Context ctx, RemoteViews v, int done, int total) {
        v.setTextViewText(R.id.kz_count, total > 0 ? ctx.getString(R.string.kz_widget_count, done, total) : "");
        v.setViewVisibility(R.id.kz_count, total > 0 ? View.VISIBLE : View.GONE);
    }

    private static void paintProgress(RemoteViews v, int done, int total) {
        if (total <= 0) {
            v.setViewVisibility(R.id.kz_progress, View.GONE);
            return;
        }
        v.setViewVisibility(R.id.kz_progress, View.VISIBLE);
        v.setProgressBar(R.id.kz_progress, total, Math.max(0, Math.min(done, total)), false);
    }

    private static String actionLabel(Context ctx, RenderModel.Row r) {
        if (r.showCheckbox || r.action.isEmpty()) return null;
        if ("foto".equals(r.action)) return ctx.getString(R.string.kz_widget_action_photo);
        if ("medir".equals(r.action)) return ctx.getString(R.string.kz_widget_action_measure);
        if ("cantidad".equals(r.action)) return ctx.getString(R.string.kz_widget_action_quantity);
        return ctx.getString(R.string.kz_widget_action_open);
    }

    private static PendingIntent headerIntent(Context ctx) {
        return openIntent(ctx, "/", 2);
    }

    private static PendingIntent refreshIntent(Context ctx) {
        Intent i = new Intent(ctx, KizunaWidgetProvider.class).setAction(KizunaWidgetProvider.ACTION_REFRESH);
        return PendingIntent.getBroadcast(ctx, 3, i, FLAGS);
    }

    /** Opens Hoy (or the given path) in the TWA and refreshes the widget. */
    private static PendingIntent openIntent(Context ctx, String path, int requestCode) {
        Intent i = new Intent(ctx, WidgetOpenActivity.class).putExtra(WidgetOpenActivity.EXTRA_PATH, path);
        i.setData(Uri.parse("kizuna-widget://open/" + requestCode));
        return PendingIntent.getActivity(ctx, requestCode, i, FLAGS);
    }

    private static PendingIntent setupIntent(Context ctx) {
        Intent i = new Intent(ctx, WidgetSetupActivity.class);
        return PendingIntent.getActivity(ctx, 4, i, FLAGS);
    }

    /** One PendingIntent per habit: the data URI keeps them distinct (extras do not count for equality). */
    private static PendingIntent toggleIntent(Context ctx, String habitId) {
        Intent i = new Intent(ctx, KizunaWidgetProvider.class)
                .setAction(KizunaWidgetProvider.ACTION_TOGGLE)
                .setData(Uri.parse("kizuna-widget://toggle/" + Uri.encode(habitId)))
                .putExtra(KizunaWidgetProvider.EXTRA_HABIT_ID, habitId);
        return PendingIntent.getBroadcast(ctx, 5, i, FLAGS);
    }
}
