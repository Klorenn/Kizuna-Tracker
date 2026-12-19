package com.kizunatracker.widget;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class WidgetRendererTest {
    @Test public void shortWidgetsKeepTwoRows() {
        assertEquals(2, WidgetRenderer.rowsFor(110));
        assertEquals(2, WidgetRenderer.rowsFor(139));
    }

    @Test public void mediumWidgetsShowThreeRows() {
        assertEquals(3, WidgetRenderer.rowsFor(140));
        assertEquals(3, WidgetRenderer.rowsFor(174));
    }

    @Test public void defaultFourByTwoShowsFourRows() {
        assertEquals(4, WidgetRenderer.rowsFor(175));
        assertEquals(4, WidgetRenderer.rowsFor(202));
        assertEquals(4, WidgetRenderer.rowsFor(0));
    }
}
